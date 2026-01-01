const mongoose = require("mongoose");

const UploadPreviewSchema = new mongoose.Schema(
  {
    headers: { type: [String], default: [] },
    rows: { type: [Object], default: [] }, // keep small (e.g., first 20 rows)
  },
  { _id: false }
);

const UploadErrorSummarySchema = new mongoose.Schema(
  {
    totalErrors: { type: Number, default: 0 },
    byField: { type: Object, default: {} }, // { phone: 123, email: 50, ... }
  },
  { _id: false }
);

const UploadSessionSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, required: true },

    filename: { type: String, default: "" },
    objectKey: { type: String, required: true },
    contentType: { type: String, default: "text/csv" },
    sizeBytes: { type: Number, default: 0 },

    status: {
      type: String,
      enum: [
        "CREATED",
        "UPLOADED",
        "VALIDATING",
        "NEEDS_FIXES",
        "READY_TO_IMPORT",
        "IMPORTING",
        "IMPORTED",
        "CANCELED",
        "FAILED",
        "ROLLING_BACK",
      ],
      default: "CREATED",
      index: true,
    },

    progressPercent: { type: Number, default: 0 },
    processedRows: { type: Number, default: 0 },

    preview: { type: UploadPreviewSchema, default: () => ({}) },
    errorSummary: { type: UploadErrorSummarySchema, default: () => ({}) },

    cancelRequested: { type: Boolean, default: false },
    importBatchId: { type: String, default: "" },

    // TTL cleanup for demo/test: set expiresAt and Mongo will auto-delete the session doc.
    // NOTE: You'll still want to cleanup storage objects in a cron/sweeper.
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);

module.exports = mongoose.model("UploadSession", UploadSessionSchema);
