const mongoose = require("mongoose");
// const slugify = require("slugify");

const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Organization name is required"],
      trim: true,
    },
    slug: {
      type: String,
      unique: true,
      lowercase: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ["individual", "team"],
      default: "individual",
    },
    planChangeRequest: {
      type: String,
      enum: ["individual", "team", null],
      default: null,
    },
    planChangeStatus: {
      type: String,
      enum: ["pending", "approved", "rejected", null],
      default: null,
    },
    status: {
      type: String, 
      enum: ["active", "inactive", "suspended"],
      default: "active",
    },
    currentPlanId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Plan",
      required: [true, "Current plan ID is required"],
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true, // This will automatically add createdAt and updatedAt fields
  }
);

// Ensure slug is unique
organizationSchema.index({ slug: 1 }, { unique: true });

module.exports = mongoose.model("Organization", organizationSchema);
