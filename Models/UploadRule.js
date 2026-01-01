const mongoose = require("mongoose");

const UploadRuleSchema = new mongoose.Schema(
  {
    uploadId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    orgId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },

    field: { type: String, required: true }, // name|phone|governorate|country|email
    type: {
      type: String,
      enum: ["TRIM", "PREFIX", "REPLACE", "NORMALIZE_PHONE_EG", "LOWERCASE", "SET_VALUE"],
      required: true,
    },
    param: { type: String, default: "" }, // PREFIX => "+20", REPLACE => "from=>to", SET_VALUE => "Egypt"

    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);

module.exports = mongoose.model("UploadRule", UploadRuleSchema);
