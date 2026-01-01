const express = require("express");
const router = express.Router();

const {
  createUpload,
  completeUpload,
  getStatus,
  listErrors,
  addRule,
  upsertPatch,
  revalidate,
  confirmImport,
  cancelUpload,
} = require("../Controllers/uploadsController");

// If your project already has protect middleware, import it instead of this path.
const { protect } = require("../middleware/authMiddleware");

router.post("/create", protect, createUpload);
router.post("/:uploadId/complete", protect, completeUpload);
router.get("/:uploadId/status", protect, getStatus);
router.get("/:uploadId/errors", protect, listErrors);

router.post("/:uploadId/rules", protect, addRule);
router.post("/:uploadId/patches", protect, upsertPatch);
router.post("/:uploadId/revalidate", protect, revalidate);

router.post("/:uploadId/confirm-import", protect, confirmImport);
router.post("/:uploadId/cancel", protect, cancelUpload);

module.exports = router;
