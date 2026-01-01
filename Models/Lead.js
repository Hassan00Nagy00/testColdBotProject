const mongoose = require("mongoose");

const LeadSchema = new mongoose.Schema(
  {
    orgId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },

    // For traceability / rollback
    uploadId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    importBatchId: { type: String, required: true, index: true },

    full_name: { type: String, required: true },
    mobile_number: { type: String, required: true },
    governorate: { type: String, required: true },
    country: { type: String, required: true },
    email: { type: String, required: true },
  },
  { timestamps: true }
);

// Prevent duplicates per org by mobile_number (you can expand to include email too if you want)
LeadSchema.index({ orgId: 1, mobile_number: 1 }, { unique: true });

module.exports = mongoose.model("Lead", LeadSchema);

