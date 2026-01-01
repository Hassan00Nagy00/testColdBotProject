/**
 * Script to create a system admin account
 *
 * Usage:
 *   node scripts/createSystemAdmin.js <email> <password>
 *
 * Or set environment variables:
 *   ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=SecureP@ss123 node scripts/createSystemAdmin.js
 *
 * This script creates a system admin account that cannot be created through registration.
 */

require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../Models/user");
const Organization = require("../Models/organization");
const Plan = require("../Models/plan");
const Subscription = require("../Models/subscribtion");
const bcrypt = require("bcryptjs");

async function createSystemAdmin() {
  try {
    // Get email and password from command line args or env vars
    const email = process.argv[2] || process.env.ADMIN_EMAIL;
    const password = process.argv[3] || process.env.ADMIN_PASSWORD;

    if (!email || !password) {
      console.error("❌ Error: Email and password are required");
      console.log("\nUsage:");
      console.log("  node scripts/createSystemAdmin.js <email> <password>");
      console.log("\nOr set environment variables:");
      console.log(
        "  ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=SecureP@ss123 node scripts/createSystemAdmin.js"
      );
      process.exit(1);
    }

    // Validate email format
    const emailRegex = /\S+@\S+\.\S+/;
    if (!emailRegex.test(email)) {
      console.error("❌ Error: Invalid email format");
      process.exit(1);
    }

    // Validate password strength
    if (password.length < 8) {
      console.error("❌ Error: Password must be at least 8 characters long");
      process.exit(1);
    }

    // Connect to MongoDB
    await mongoose.connect(process.env.MONGO_URI);
    console.log("✅ Connected to MongoDB");

    // Check if user already exists
    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
      // Update existing user to system admin
      if (existingUser.globalRole === "system_admin") {
        console.log("ℹ️  User already exists and is already a system admin");
        await mongoose.disconnect();
        process.exit(0);
      }

      // Update password and global role
      const hashedPassword = await bcrypt.hash(password, 10);
      existingUser.password = hashedPassword;
      existingUser.globalRole = "system_admin";
      await existingUser.save();
      console.log("✅ Updated existing user to system admin");
      await mongoose.disconnect();
      process.exit(0);
    }

    // Get or create default starter plan
    let defaultPlan = await Plan.findOne({ code: "starter" });
    if (!defaultPlan) {
      defaultPlan = await Plan.create({
        name: "Starter",
        code: "starter",
        priceMonthly: 0,
        description: "Starter plan with basic features",
        limits: {
          maxAgents: 1,
          maxUsers: 1,
          dailyCallLimit: 10,
          maxConcurrentCalls: 1,
          maxMinutesPerMonth: 100,
          maxPhoneNumbers: 1,
        },
        features: ["1 AI Agent", "10 calls per day", "Basic analytics", "Email support"],
      });
      console.log("✅ Created default starter plan");
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create organization for system admin
    const orgName = `System Admin Workspace`;
    const organization = new Organization({
      name: orgName,
      type: "individual",
      currentPlanId: defaultPlan._id,
      ownerId: null,
    });
    await organization.save();
    console.log("✅ Created organization");

    // Create system admin user
    const user = new User({
      name: "System Admin",
      email: email.toLowerCase(),
      password: hashedPassword,
      accountType: "individual",
      role: "owner",
      globalRole: "system_admin", // This is the only way to set system_admin
      orgId: organization._id,
    });
    await user.save();
    console.log("✅ Created system admin user");

    // Update organization with owner
    organization.ownerId = user._id;
    await organization.save();

    // Create initial subscription
    const trialDays = 14;
    const trialEndsAt = new Date();
    trialEndsAt.setDate(trialEndsAt.getDate() + trialDays);

    await Subscription.create({
      orgId: organization._id,
      planId: defaultPlan._id,
      status: "trialing",
      startDate: new Date(),
      billingPeriod: "monthly",
      trialEndsAt: trialEndsAt,
    });
    console.log("✅ Created subscription");

    console.log("\n✅ System admin created successfully!");
    console.log(`   Email: ${email}`);
    console.log(`   User ID: ${user._id}`);
    console.log(`   Organization ID: ${organization._id}`);
    console.log("\n⚠️  Keep the password secure!");

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error("❌ Error creating system admin:", error.message);
    await mongoose.disconnect();
    process.exit(1);
  }
}

createSystemAdmin();
