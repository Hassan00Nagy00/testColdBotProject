const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    orgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization ID is required"],
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User ID is required"],
    },
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Plan",
      required: [true, "Plan ID is required"],
    },
    sessionId: {
      type: String,
      required: [true, "Kashier session ID is required"],
      unique: true,
    },
    orderId: {
      type: String,
      required: [true, "Order ID is required"],
      unique: true,
    },
    amount: {
      type: Number,
      required: [true, "Amount is required"],
      min: 0,
    },
    currency: {
      type: String,
      required: [true, "Currency is required"],
      default: "EGP",
    },
    status: {
      type: String,
      enum: ["pending", "success", "failed", "expired", "refunded"],
      default: "pending",
    },
    paymentMethod: {
      type: String,
      enum: ["card", "wallet", "bank_installments", "fawry"],
    },
    kashierResponse: {
      type: mongoose.Schema.Types.Mixed,
    },
    failureReason: {
      type: String,
    },
    refundedAmount: {
      type: Number,
      default: 0,
    },
    metaData: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes for better query performance
paymentSchema.index({ orgId: 1, status: 1 });
paymentSchema.index({ userId: 1 });
paymentSchema.index({ createdAt: -1 });

module.exports = mongoose.model("Payment", paymentSchema);
