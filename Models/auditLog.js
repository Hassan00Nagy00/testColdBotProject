const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    actorUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Actor user ID is required"],
    },
    actorOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      default: null,
    },
    action: {
      type: String,
      required: [true, "Action is required"],
      trim: true,
    },
    targetType: {
      type: String,
      required: [true, "Target type is required"],
      trim: true,
    },
    targetId: {
      type: mongoose.Schema.Types.Mixed, // Can be ObjectId or string
      required: [true, "Target ID is required"],
    },
    requestId: {
      type: String,
      trim: true,
    },
    ip: {
      type: String,
      trim: true,
    },
    userAgent: {
      type: String,
      trim: true,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    result: {
      type: String,
      enum: ["success", "fail"],
      default: "success",
    },
  },
  {
    timestamps: false, // We only want createdAt, not updatedAt
  }
);

// Add createdAt with default
auditLogSchema.add({
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

// Indexes for efficient querying
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ actorUserId: 1, createdAt: -1 });
auditLogSchema.index({ targetType: 1, targetId: 1 });
auditLogSchema.index({ createdAt: -1 }); // For date range queries

module.exports = mongoose.model("AuditLog", auditLogSchema);
