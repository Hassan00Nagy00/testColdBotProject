const mongoose = require("mongoose");

const subscriptionSchema = new mongoose.Schema(
  {
    orgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Organization",
      required: [true, "Organization ID is required"],
    },
    planId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Plan",
      required: [true, "Plan ID is required"],
    },
    status: {
      type: String,
      enum: ["trialing", "active", "past_due", "canceled"],
      required: [true, "Status is required"],
      default: "trialing",
    },
    startDate: {
      type: Date,
      required: [true, "Start date is required"],
    },
    endDate: {
      type: Date,
    },
    renewalDate: {
      type: Date,
    },
    billingPeriod: {
      type: String,
      enum: ["monthly", "yearly"],
      required: [true, "Billing period is required"],
    },
    trialEndsAt: {
      type: Date,
    },
    cancelAt: {
      type: Date,
    },
  },
  {
    timestamps: true, // This will automatically add createdAt and updatedAt fields
  }
);

// Add indexes for frequently queried fields
subscriptionSchema.index({ renewalDate: 1 });
subscriptionSchema.index({ status: 1, trialEndsAt: 1 });

// Add a compound unique index to prevent multiple active subscriptions for the same org
// This also serves as the index for { orgId: 1, status: 1 } queries
subscriptionSchema.index(
  { orgId: 1, status: 1 },
  {
    unique: true,
    partialFilterExpression: {
      status: { $in: ["trialing", "active", "past_due"] },
    },
  }
);

module.exports = mongoose.model("Subscription", subscriptionSchema);
