const mongoose = require("mongoose");
const crypto = require("crypto");
const { PassThrough } = require("stream");

const {
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");
const { parse } = require("csv-parse");

const UploadSession = require("../models/UploadSession");
const UploadError = require("../models/UploadError");
const UploadRule = require("../models/UploadRule");
const UploadPatch = require("../models/UploadPatch");
const Lead = require("../models/Lead");

const { createS3Client } = require("../utils/s3Client");
const {
  REQUIRED_FIELDS,
  computeHeaderMapping,
  validateLeadRow,
  applyRulesAndPatches,
} = require("../utils/leadsCsv");

const S3_BUCKET = process.env.S3_BUCKET;

const DEFAULT_PRESIGN_SECONDS = Number(process.env.PRESIGN_SECONDS || 900); // 15 minutes
const DEFAULT_TTL_HOURS = Number(process.env.UPLOADS_TTL_HOURS || 24);
const PREVIEW_ROWS_TO_STORE = Number(process.env.PREVIEW_ROWS_TO_STORE || 20);
const ERROR_INSERT_BATCH = 1000;
const LEAD_BULK_BATCH = 1000;
const PROGRESS_UPDATE_EVERY_ROWS = 5000;

const runningJobs = new Map(); // uploadId -> { type, abort: boolean }

function toObjectId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) return null;
  return new mongoose.Types.ObjectId(id);
}

function nowPlusHours(h) {
  return new Date(Date.now() + h * 60 * 60 * 1000);
}

function jsonError(res, code, message, details) {
  return res.status(code).json({ status: "error", message, details });
}

async function loadSessionOr404(uploadId, orgId) {
  const session = await UploadSession.findOne({ _id: uploadId, orgId });
  return session;
}

function groupRules(rules) {
  /** @type {Record<string, Array<{type:string,param:string}>>} */
  const byField = {};
  for (const r of rules) {
    if (!byField[r.field]) byField[r.field] = [];
    byField[r.field].push({ type: r.type, param: r.param || "" });
  }
  return byField;
}

function buildPatchesMap(patches) {
  // Map<rowNumberStr, Map<field, value>>
  const out = new Map();
  for (const p of patches) {
    const key = String(p.rowNumber);
    if (!out.has(key)) out.set(key, new Map());
    out.get(key).set(p.field, p.value);
  }
  return out;
}

function scheduleJob(uploadId, type, jobFn) {
  const key = String(uploadId);
  if (runningJobs.has(key)) return false;
  runningJobs.set(key, { type, abort: false });
  jobFn()
    .catch(() => {})
    .finally(() => runningJobs.delete(key));
  return true;
}

async function isCancelRequested(uploadId, orgId) {
  const s = await UploadSession.findOne({ _id: uploadId, orgId }).select(
    "cancelRequested status"
  );
  if (!s) return true;
  return s.cancelRequested || s.status === "CANCELED";
}

async function updateProgress(uploadId, orgId, patch) {
  await UploadSession.updateOne({ _id: uploadId, orgId }, { $set: patch });
}

/**
 * Streaming scan from storage:
 * - mode: "validate" or "import"
 * - applyFixes: when true, applies saved rules + patches before validation/import
 */
async function scanCsvFromStorage({ uploadId, orgId, mode, applyFixes }) {
  const s3 = createS3Client();
  const session = await UploadSession.findOne({ _id: uploadId, orgId });
  if (!session) throw new Error("Upload session not found");

  const objectKey = session.objectKey;
  const expiresAt = session.expiresAt;

  // Load rules / patches if requested
  let rulesByField = {};
  let patchesByRowField = new Map();
  if (applyFixes) {
    const [rules, patches] = await Promise.all([
      UploadRule.find({ uploadId, orgId }).lean(),
      UploadPatch.find({ uploadId, orgId }).lean(),
    ]);
    rulesByField = groupRules(rules);
    patchesByRowField = buildPatchesMap(patches);
  }

  // Prepare summary
  let processedRows = 0;
  let totalErrors = 0;
  /** @type {Record<string, number>} */
  const byField = {};
  const previewRows = [];
  const previewHeaders = [...REQUIRED_FIELDS];

  // Cleanup old errors before validation/revalidate
  if (mode === "validate") {
    await UploadError.deleteMany({ uploadId, orgId });
  }

  // HEAD for size (for progress)
  const head = await s3.send(
    new HeadObjectCommand({ Bucket: S3_BUCKET, Key: objectKey })
  );
  const totalBytes = Number(head.ContentLength || 0);

  const get = await s3.send(
    new GetObjectCommand({ Bucket: S3_BUCKET, Key: objectKey })
  );
  const body = get.Body;
  if (!body || typeof body.pipe !== "function")
    throw new Error("Storage returned empty stream");

  // Tee stream into pass-through so we can count bytes
  const pass = new PassThrough();
  body.pipe(pass);

  let bytesRead = 0;
  pass.on("data", (chunk) => {
    bytesRead += chunk.length;
  });

  // Columns mapping (capture missing headers info)
  let headerMissing = [];
  let mappedColumns = [];
  const parser = parse({
    bom: true,
    relax_column_count: true,
    skip_empty_lines: true,
    columns: (rawHeaders) => {
      const info = computeHeaderMapping(rawHeaders);
      mappedColumns = info.mappedColumns;
      headerMissing = info.missing;
      return mappedColumns;
    },
  });

  pass.pipe(parser);

  let rowNumber = 1; // header is line 1, first record => line 2
  let errorDocs = [];

  const updateTick = async () => {
    const progressPercent =
      totalBytes > 0
        ? Math.min(99, Math.floor((bytesRead / totalBytes) * 100))
        : 0;
    await updateProgress(uploadId, orgId, {
      progressPercent,
      processedRows,
      errorSummary: { totalErrors, byField },
    });
  };

  try {
    for await (const record of parser) {
      rowNumber += 1;
      processedRows += 1;

      // Guard: if headers missing, stop quickly (we detect them at start of parsing)
      if (headerMissing.length) {
        throw new Error(
          `Missing required columns: ${headerMissing.join(", ")}`
        );
      }

      // Build canonical row
      const baseRow = {
        name: record.name ?? "",
        phone: record.phone ?? "",
        governorate: record.governorate ?? "",
        country: record.country ?? "",
        email: record.email ?? "",
        __rowNumber: rowNumber, // used for patch lookup
      };

      const rowForProcessing = applyFixes
        ? applyRulesAndPatches(baseRow, rulesByField, patchesByRowField)
        : baseRow;

      const { issues, normalized } = validateLeadRow(rowForProcessing);

      if (previewRows.length < PREVIEW_ROWS_TO_STORE)
        previewRows.push(normalized);

      if (issues.length) {
        totalErrors += issues.length;
        for (const issue of issues)
          byField[issue.field] = (byField[issue.field] || 0) + 1;

        if (mode === "validate") {
          errorDocs.push({
            uploadId,
            orgId,
            rowNumber,
            values: normalized,
            issues,
            expiresAt,
          });
          if (errorDocs.length >= ERROR_INSERT_BATCH) {
            await UploadError.insertMany(errorDocs, { ordered: false });
            errorDocs = [];
          }
        } else {
          // import mode should not have issues
          throw new Error(
            `Row ${rowNumber} still has validation issues; run revalidate before import.`
          );
        }
      }

      if (processedRows % PROGRESS_UPDATE_EVERY_ROWS === 0) {
        if (await isCancelRequested(uploadId, orgId))
          throw new Error("CANCELED");
        await updateTick();
      }
    }

    if (mode === "validate" && errorDocs.length) {
      await UploadError.insertMany(errorDocs, { ordered: false });
      errorDocs = [];
    }

    if (await isCancelRequested(uploadId, orgId)) throw new Error("CANCELED");

    // Final progress update
    await updateProgress(uploadId, orgId, {
      progressPercent: mode === "import" ? 99 : 100,
      processedRows,
      preview: { headers: previewHeaders, rows: previewRows },
      errorSummary: { totalErrors, byField },
    });

    return { processedRows, totalErrors };
  } finally {
    try {
      body.destroy?.();
    } catch {}
  }
}

async function importCsvToMongo({ uploadId, orgId }) {
  const s3 = createS3Client();
  const session = await UploadSession.findOne({ _id: uploadId, orgId });
  if (!session) throw new Error("Upload session not found");

  const objectKey = session.objectKey;
  const expiresAt = session.expiresAt;

  const [rules, patches] = await Promise.all([
    UploadRule.find({ uploadId, orgId }).lean(),
    UploadPatch.find({ uploadId, orgId }).lean(),
  ]);
  const rulesByField = groupRules(rules);
  const patchesByRowField = buildPatchesMap(patches);

  const head = await s3.send(
    new HeadObjectCommand({ Bucket: S3_BUCKET, Key: objectKey })
  );
  const totalBytes = Number(head.ContentLength || 0);

  const get = await s3.send(
    new GetObjectCommand({ Bucket: S3_BUCKET, Key: objectKey })
  );
  const body = get.Body;
  if (!body || typeof body.pipe !== "function")
    throw new Error("Storage returned empty stream");

  const pass = new PassThrough();
  body.pipe(pass);

  let bytesRead = 0;
  pass.on("data", (chunk) => {
    bytesRead += chunk.length;
  });

  let headerMissing = [];
  const parser = parse({
    bom: true,
    relax_column_count: true,
    skip_empty_lines: true,
    columns: (rawHeaders) => {
      const info = computeHeaderMapping(rawHeaders);
      headerMissing = info.missing;
      return info.mappedColumns;
    },
  });
  pass.pipe(parser);

  const importBatchId = crypto.randomUUID();
  await UploadSession.updateOne(
    { _id: uploadId, orgId },
    {
      $set: {
        importBatchId,
        status: "IMPORTING",
        progressPercent: 0,
        cancelRequested: false,
      },
    }
  );

  let processedRows = 0;
  let rowNumber = 1;
  let bulkOps = [];

  const flush = async () => {
    if (!bulkOps.length) return;
    try {
      await Lead.bulkWrite(bulkOps, { ordered: false });
    } catch (e) {
      // Duplicate keys are expected with unique index; ignore them.
      // If you want to count duplicates, inspect e.writeErrors.
    } finally {
      bulkOps = [];
    }
  };

  const updateTick = async () => {
    const progressPercent =
      totalBytes > 0
        ? Math.min(99, Math.floor((bytesRead / totalBytes) * 100))
        : 0;
    await updateProgress(uploadId, orgId, { progressPercent, processedRows });
  };

  try {
    for await (const record of parser) {
      rowNumber += 1;
      processedRows += 1;

      if (headerMissing.length)
        throw new Error(
          `Missing required columns: ${headerMissing.join(", ")}`
        );

      const baseRow = {
        name: record.name ?? "",
        phone: record.phone ?? "",
        governorate: record.governorate ?? "",
        country: record.country ?? "",
        email: record.email ?? "",
        __rowNumber: rowNumber,
      };

      const fixed = applyRulesAndPatches(
        baseRow,
        rulesByField,
        patchesByRowField
      );
      const { issues, normalized } = validateLeadRow(fixed);
      if (issues.length)
        throw new Error(
          `Row ${rowNumber} still has validation issues; cannot import.`
        );

      bulkOps.push({
        updateOne: {
          filter: { orgId, phone: normalized.phone },
          update: {
            $setOnInsert: {
              orgId,
              uploadId,
              importBatchId,
              name: normalized.name,
              phone: normalized.phone,
              governorate: normalized.governorate,
              country: normalized.country,
              email: normalized.email,
            },
          },
          upsert: true,
        },
      });

      if (bulkOps.length >= LEAD_BULK_BATCH) await flush();

      if (processedRows % PROGRESS_UPDATE_EVERY_ROWS === 0) {
        if (await isCancelRequested(uploadId, orgId))
          throw new Error("CANCELED");
        await updateTick();
      }
    }

    await flush();

    if (await isCancelRequested(uploadId, orgId)) throw new Error("CANCELED");

    await UploadSession.updateOne(
      { _id: uploadId, orgId },
      { $set: { status: "IMPORTED", progressPercent: 100, processedRows } }
    );

    // optional: delete raw object after import
    if (process.env.DELETE_OBJECT_AFTER_IMPORT === "true") {
      try {
        await s3.send(
          new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: objectKey })
        );
      } catch {}
    }

    return { importBatchId, processedRows };
  } catch (err) {
    // if canceled or failed, rollback inserted docs for this batch
    if (String(err?.message || "").includes("CANCELED")) {
      await UploadSession.updateOne(
        { _id: uploadId, orgId },
        { $set: { status: "ROLLING_BACK" } }
      );
      await Lead.deleteMany({ orgId, uploadId, importBatchId });
      await UploadSession.updateOne(
        { _id: uploadId, orgId },
        { $set: { status: "CANCELED" } }
      );
      return { importBatchId, processedRows, canceled: true };
    }

    await UploadSession.updateOne(
      { _id: uploadId, orgId },
      { $set: { status: "FAILED" } }
    );
    throw err;
  } finally {
    try {
      body.destroy?.();
    } catch {}
  }
}

// ======================= CONTROLLER HANDLERS =======================

/**
 * POST /api/uploads/create
 * Returns a presigned PUT URL for S3-compatible object storage.
 */
async function createUpload(req, res) {
  try {
    if (!S3_BUCKET) return jsonError(res, 500, "Missing S3_BUCKET env var");

    const orgId = toObjectId(req.user.orgId);
    const userId = toObjectId(req.user.id);
    if (!orgId || !userId) return jsonError(res, 401, "Invalid auth context");

    const uploadId = new mongoose.Types.ObjectId();
    const objectKey = `uploads/${orgId.toString()}/${uploadId.toString()}.csv`;

    const expiresAt = nowPlusHours(DEFAULT_TTL_HOURS);

    await UploadSession.create({
      _id: uploadId,
      orgId,
      createdByUserId: userId,
      objectKey,
      status: "CREATED",
      expiresAt,
    });

    const s3 = createS3Client();
    const cmd = new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: objectKey,
      ContentType: "text/csv",
    });

    const presignedPutUrl = await getSignedUrl(s3, cmd, {
      expiresIn: DEFAULT_PRESIGN_SECONDS,
    });

    return res.json({
      uploadId: uploadId.toString(),
      objectKey,
      presignedPutUrl,
      expiresAtEpochMs: expiresAt.getTime(),
    });
  } catch (err) {
    return jsonError(res, 500, "Failed to create upload session", {
      error: String(err?.message || err),
    });
  }
}

/**
 * POST /api/uploads/:uploadId/complete
 * Marks upload as completed and starts server-side validation in the background.
 */
async function completeUpload(req, res) {
  try {
    const orgId = toObjectId(req.user.orgId);
    const uploadId = toObjectId(req.params.uploadId);
    if (!orgId || !uploadId) return jsonError(res, 400, "Invalid uploadId");

    const session = await loadSessionOr404(uploadId, orgId);
    if (!session) return jsonError(res, 404, "Upload session not found");

    if (["CANCELED", "IMPORTED"].includes(session.status)) {
      return jsonError(
        res,
        400,
        `Cannot complete upload in status ${session.status}`
      );
    }

    await UploadSession.updateOne(
      { _id: uploadId, orgId },
      {
        $set: {
          status: "VALIDATING",
          progressPercent: 0,
          processedRows: 0,
          cancelRequested: false,
        },
      }
    );

    scheduleJob(uploadId, "validate", async () => {
      try {
        const result = await scanCsvFromStorage({
          uploadId,
          orgId,
          mode: "validate",
          applyFixes: false,
        });
        const nextStatus =
          result.totalErrors > 0 ? "NEEDS_FIXES" : "READY_TO_IMPORT";
        await UploadSession.updateOne(
          { _id: uploadId, orgId },
          { $set: { status: nextStatus } }
        );
      } catch (err) {
        if (String(err?.message || "").includes("CANCELED")) {
          await UploadSession.updateOne(
            { _id: uploadId, orgId },
            { $set: { status: "CANCELED" } }
          );
          return;
        }
        await UploadSession.updateOne(
          { _id: uploadId, orgId },
          { $set: { status: "FAILED" } }
        );
      }
    });

    return res.json({ status: "ok" });
  } catch (err) {
    return jsonError(res, 500, "Failed to start validation", {
      error: String(err?.message || err),
    });
  }
}

/**
 * GET /api/uploads/:uploadId/status
 */
async function getStatus(req, res) {
  try {
    const orgId = toObjectId(req.user.orgId);
    const uploadId = toObjectId(req.params.uploadId);
    if (!orgId || !uploadId) return jsonError(res, 400, "Invalid uploadId");

    const session = await UploadSession.findOne({
      _id: uploadId,
      orgId,
    }).lean();
    if (!session) return jsonError(res, 404, "Upload session not found");

    return res.json({
      uploadId: session._id.toString(),
      status: session.status,
      progressPercent: session.progressPercent,
      processedRows: session.processedRows,
      preview: session.preview,
      errorSummary: session.errorSummary,
      expiresAtEpochMs: session.expiresAt.getTime(),
    });
  } catch (err) {
    return jsonError(res, 500, "Failed to read status");
  }
}

/**
 * GET /api/uploads/:uploadId/errors?page=&pageSize=
 */
async function listErrors(req, res) {
  try {
    const orgId = toObjectId(req.user.orgId);
    const uploadId = toObjectId(req.params.uploadId);
    if (!orgId || !uploadId) return jsonError(res, 400, "Invalid uploadId");

    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(
      200,
      Math.max(1, Number(req.query.pageSize || 50))
    );
    const skip = (page - 1) * pageSize;

    const [total, items] = await Promise.all([
      UploadError.countDocuments({ uploadId, orgId }),
      UploadError.find({ uploadId, orgId })
        .sort({ rowNumber: 1 })
        .skip(skip)
        .limit(pageSize)
        .lean(),
    ]);

    return res.json({
      page,
      pageSize,
      total,
      items: items.map((it) => ({
        rowNumber: it.rowNumber,
        values: it.values,
        issues: it.issues,
      })),
    });
  } catch (err) {
    return jsonError(res, 500, "Failed to list errors");
  }
}

/**
 * POST /api/uploads/:uploadId/rules
 * body: { field, type, param? }
 */
async function addRule(req, res) {
  try {
    const orgId = toObjectId(req.user.orgId);
    const userId = toObjectId(req.user.id);
    const uploadId = toObjectId(req.params.uploadId);
    if (!orgId || !uploadId) return jsonError(res, 400, "Invalid uploadId");

    const session = await loadSessionOr404(uploadId, orgId);
    if (!session) return jsonError(res, 404, "Upload session not found");
    if (["IMPORTED", "CANCELED"].includes(session.status))
      return jsonError(res, 400, `Cannot edit in status ${session.status}`);

    const field = String(req.body.field || "").trim();
    const type = String(req.body.type || "").trim();
    const param = String(req.body.param || "").trim();

    if (!REQUIRED_FIELDS.includes(field))
      return jsonError(res, 400, "Invalid field");
    if (
      ![
        "TRIM",
        "PREFIX",
        "REPLACE",
        "NORMALIZE_PHONE_EG",
        "LOWERCASE",
        "SET_VALUE",
      ].includes(type)
    )
      return jsonError(res, 400, "Invalid rule type");

    await UploadRule.create({
      uploadId,
      orgId,
      field,
      type,
      param,
      expiresAt: session.expiresAt,
    });

    return res.json({ status: "ok" });
  } catch (err) {
    return jsonError(res, 500, "Failed to save rule");
  }
}

/**
 * POST /api/uploads/:uploadId/patches
 * body: { rowNumber, field, value }
 */
async function upsertPatch(req, res) {
  try {
    const orgId = toObjectId(req.user.orgId);
    const uploadId = toObjectId(req.params.uploadId);
    if (!orgId || !uploadId) return jsonError(res, 400, "Invalid uploadId");

    const session = await loadSessionOr404(uploadId, orgId);
    if (!session) return jsonError(res, 404, "Upload session not found");
    if (["IMPORTED", "CANCELED"].includes(session.status))
      return jsonError(res, 400, `Cannot edit in status ${session.status}`);

    const rowNumber = Number(req.body.rowNumber);
    const field = String(req.body.field || "").trim();
    const value = String(req.body.value ?? "").trim();

    if (!Number.isFinite(rowNumber) || rowNumber < 2)
      return jsonError(res, 400, "Invalid rowNumber");
    if (!REQUIRED_FIELDS.includes(field))
      return jsonError(res, 400, "Invalid field");

    await UploadPatch.updateOne(
      { uploadId, orgId, rowNumber, field },
      { $set: { value, expiresAt: session.expiresAt } },
      { upsert: true }
    );

    return res.json({ status: "ok" });
  } catch (err) {
    return jsonError(res, 500, "Failed to save patch");
  }
}

/**
 * POST /api/uploads/:uploadId/revalidate
 * Re-run validation, applying rules+patches.
 */
async function revalidate(req, res) {
  try {
    const orgId = toObjectId(req.user.orgId);
    const uploadId = toObjectId(req.params.uploadId);
    if (!orgId || !uploadId) return jsonError(res, 400, "Invalid uploadId");

    const session = await loadSessionOr404(uploadId, orgId);
    if (!session) return jsonError(res, 404, "Upload session not found");
    if (["IMPORTED", "CANCELED"].includes(session.status))
      return jsonError(
        res,
        400,
        `Cannot revalidate in status ${session.status}`
      );

    await UploadError.deleteMany({ uploadId, orgId });
    await UploadSession.updateOne(
      { _id: uploadId, orgId },
      { $set: { status: "VALIDATING", progressPercent: 0, processedRows: 0 } }
    );

    scheduleJob(uploadId, "revalidate", async () => {
      try {
        const result = await scanCsvFromStorage({
          uploadId,
          orgId,
          mode: "validate",
          applyFixes: true,
        });
        const nextStatus =
          result.totalErrors > 0 ? "NEEDS_FIXES" : "READY_TO_IMPORT";
        await UploadSession.updateOne(
          { _id: uploadId, orgId },
          { $set: { status: nextStatus } }
        );
      } catch (err) {
        if (String(err?.message || "").includes("CANCELED")) {
          await UploadSession.updateOne(
            { _id: uploadId, orgId },
            { $set: { status: "CANCELED" } }
          );
          return;
        }
        await UploadSession.updateOne(
          { _id: uploadId, orgId },
          { $set: { status: "FAILED" } }
        );
      }
    });

    return res.json({ status: "ok" });
  } catch (err) {
    return jsonError(res, 500, "Failed to start revalidation");
  }
}

/**
 * POST /api/uploads/:uploadId/confirm-import
 * Starts import job (streaming) into MongoDB.
 */
async function confirmImport(req, res) {
  try {
    const orgId = toObjectId(req.user.orgId);
    const uploadId = toObjectId(req.params.uploadId);
    if (!orgId || !uploadId) return jsonError(res, 400, "Invalid uploadId");

    const session = await loadSessionOr404(uploadId, orgId);
    if (!session) return jsonError(res, 404, "Upload session not found");

    if (session.status !== "READY_TO_IMPORT") {
      return jsonError(
        res,
        400,
        `Upload status must be READY_TO_IMPORT (current: ${session.status})`
      );
    }

    const started = scheduleJob(uploadId, "import", async () => {
      try {
        await importCsvToMongo({ uploadId, orgId });
      } catch (err) {
        // errors handled inside importCsvToMongo
      }
    });

    if (!started)
      return jsonError(res, 409, "Job already running for this upload");

    return res.json({ status: "ok" });
  } catch (err) {
    return jsonError(res, 500, "Failed to start import");
  }
}

/**
 * POST /api/uploads/:uploadId/cancel
 * Cancels the session and cleans up staging docs (and optionally deletes object).
 */
async function cancelUpload(req, res) {
  try {
    const orgId = toObjectId(req.user.orgId);
    const uploadId = toObjectId(req.params.uploadId);
    if (!orgId || !uploadId) return jsonError(res, 400, "Invalid uploadId");

    const session = await loadSessionOr404(uploadId, orgId);
    if (!session) return jsonError(res, 404, "Upload session not found");

    await UploadSession.updateOne(
      { _id: uploadId, orgId },
      { $set: { cancelRequested: true, status: "CANCELED" } }
    );

    // If it was importing, try rollback based on current importBatchId
    if (session.status === "IMPORTING" && session.importBatchId) {
      await UploadSession.updateOne(
        { _id: uploadId, orgId },
        { $set: { status: "ROLLING_BACK" } }
      );
      await Lead.deleteMany({
        orgId,
        uploadId,
        importBatchId: session.importBatchId,
      });
      await UploadSession.updateOne(
        { _id: uploadId, orgId },
        { $set: { status: "CANCELED" } }
      );
    }

    // Cleanup staging collections
    await Promise.all([
      UploadError.deleteMany({ uploadId, orgId }),
      UploadRule.deleteMany({ uploadId, orgId }),
      UploadPatch.deleteMany({ uploadId, orgId }),
    ]);

    // Optional delete object (recommended for test/demo)
    if (process.env.DELETE_OBJECT_ON_CANCEL !== "false") {
      try {
        const s3 = createS3Client();
        await s3.send(
          new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: session.objectKey })
        );
      } catch {}
    }

    return res.json({ status: "ok" });
  } catch (err) {
    return jsonError(res, 500, "Failed to cancel upload");
  }
}

module.exports = {
  createUpload,
  completeUpload,
  getStatus,
  listErrors,
  addRule,
  upsertPatch,
  revalidate,
  confirmImport,
  cancelUpload,
};
