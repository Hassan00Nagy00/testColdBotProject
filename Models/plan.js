const mongoose = require("mongoose");

const planSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Plan name is required"],
      trim: true,
      unique: true,
    },
    code: {
      type: String,
      required: [true, "Plan code is required"],
      trim: true,
      lowercase: true,
      unique: true,
    },
    priceMonthly: {
      type: Number,
      required: [true, "Monthly price is required"],
      min: 0,
    },
    description: {
      type: String,
      required: [true, "Description is required"],
      trim: true,
    },
    limits: {
      maxAgents: {
        type: Number,
        default: 0,
      },
      maxUsers: {
        type: Number,
        required: true,
        min: 1,
      },
      dailyCallLimit: {
        type: Number,
        required: true,
        min: 0,
      },
      maxConcurrentCalls: {
        type: Number,
        default: 0,
      },
      maxMinutesPerMonth: {
        type: Number,
        default: 0,
        min: 0,
      },
      maxPhoneNumbers: {
        type: Number,
        default: 0,
      },
    },
    features: [
      {
        type: String,
        trim: true,
      },
    ],
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true, // This will automatically add createdAt and updatedAt fields
  }
);

// Index already defined with unique: true in schema, no need to add it again

module.exports = mongoose.model("Plan", planSchema);
