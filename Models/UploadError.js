const mongoose = require("mongoose");

const IssueSchema = new mongoose.Schema(
  {
    field: { type: String, required: true },
    code: { type: String, required: true },
    message: { type: String, required: true },
  },
  { _id: false }
);

const UploadErrorSchema = new mongoose.Schema(
  {
    uploadId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    orgId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    rowNumber: { type: Number, required: true, index: true }, // CSV line number (starting at 2 because header is line 1)

    values: { type: Object, default: {} }, // canonical subset: name, phone, governorate, country, email
    issues: { type: [IssueSchema], default: [] },

    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);

UploadErrorSchema.index({ uploadId: 1, rowNumber: 1 });

module.exports = mongoose.model("UploadError", UploadErrorSchema);
