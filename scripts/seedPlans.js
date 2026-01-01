const mongoose = require("mongoose");
const Plan = require("../Models/plan");
require("dotenv").config();

async function seedPlans() {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("✅ Connected to MongoDB");

    // Clear existing plans to ensure fresh start with correct fields
    await Plan.deleteMany({}); 
    // Actually better to update in place to preserve IDs if possible, but for big changes upsert is fine.

    const plans = [
      {
        name: "Starter",
        code: "starter",
        priceMonthly: 0,
        description: "Perfect for individuals",
        limits: {
          maxUsers: 1,
          dailyCallLimit: 5,
          maxMinutesPerMonth: 100,

        },
        isActive: true
      },
      {
        name: "Professional",
        code: "pro",
        priceMonthly: 499,
        description: "For growing teams",
        limits: {
          maxUsers: 5,
          dailyCallLimit: 10,
          maxMinutesPerMonth: 2000,
        },

        isActive: true
      },
      {
        name: "Enterprise",
        code: "enterprise",
        priceMonthly: 1250,
        description: "Scale your operations",
        limits: {
          maxUsers: 20,
          dailyCallLimit: 100,
          maxMinutesPerMonth: 5000,

        },
        isActive: true
      }
    ];

    console.log("Updating plans...");
    
    for (const plan of plans) {
      await Plan.findOneAndUpdate(
        { code: plan.code },
        plan,
        { upsert: true, new: true, runValidators: true }
      );
      console.log(`✅ Processed plan: ${plan.name} (Active: ${plan.isActive})`);
    }

    await mongoose.disconnect();
    console.log("✅ Done");
  } catch (error) {
    console.error("❌ Error seeding plans:", error);
    process.exit(1);
  }
}

seedPlans();
