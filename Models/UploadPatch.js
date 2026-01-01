const mongoose = require("mongoose");

const UploadPatchSchema = new mongoose.Schema(
  {
    uploadId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    orgId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },

    rowNumber: { type: Number, required: true, index: true },
    field: { type: String, required: true }, // name|phone|governorate|country|email
    value: { type: String, default: "" },

    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);

UploadPatchSchema.index({ uploadId: 1, rowNumber: 1, field: 1 }, { unique: true });

module.exports = mongoose.model("UploadPatch", UploadPatchSchema);
