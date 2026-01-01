const User = require("../Models/user");
const Organization = require("../Models/organization");
const Plan = require("../Models/plan");
const Subscription = require("../Models/subscribtion");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const slugify = require("slugify");
const crypto = require("crypto");
const mongoose = require("mongoose");

async function register(req, res, next) {
  // Start a session for transaction
  const session = await mongoose.startSession();
  session.startTransaction();
  
  try {
    const {
      name,
      email,
      password,
      accountType = "individual",
      organizationName,
    } = req.body;

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      await session.abortTransaction();
      session.endSession();
      const err = new Error("This email address is already registered. Please use a different email or try logging in.");
      err.statusCode = 409;
      return next(err);
    }

    // Get default starter plan
    let defaultPlan = await Plan.findOne({ code: "starter" });
    if (!defaultPlan) {
      // Create a default starter plan if it doesn't exist
      defaultPlan = await Plan.create([{
        name: "Starter",
        code: "starter",
        priceMonthly: 0,
        description: "Starter plan with basic features for new users",
        limits: {
          maxAgents: 1,
          maxUsers: 1,
          dailyCallLimit: 10,
          maxConcurrentCalls: 1,
          maxMinutesPerMonth: 60, // 60 minutes per month for starter tier
          maxPhoneNumbers: 1,
        },
        features: ["1 AI Agent", "10 calls per day", "Basic analytics", "Email support"],
      }], { session });
      defaultPlan = defaultPlan[0];
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create organization first (user needs orgId)
    let orgName =
      accountType === "organization" && organizationName
        ? organizationName
        : `${name}'s Workspace`;

    // Generate a unique slug
    let slug = slugify(orgName, { lower: true, strict: true });
    // Append random string to ensure uniqueness of slug
    const uniqueSuffix = crypto.randomBytes(4).toString("hex");
    slug = `${slug}-${uniqueSuffix}`;

    // Create organization document (not saved yet)
    const organization = new Organization({
      name: orgName,
      slug: slug,
      type: accountType === "organization" ? "team" : "individual",
      currentPlanId: defaultPlan._id,
      ownerId: null, // Will be updated after user creation
    });

    // Create user with organization reference
    // Explicitly set globalRole to "user" - system admin cannot be created via registration
    const user = new User({
      name,
      email,
      password: hashedPassword,
      accountType,
      role: "owner", // First user is always owner of their org
      globalRole: "user", // Always "user" - system admin must be set manually
      orgId: organization._id,
    });

    // Save user within transaction
    await user.save({ session });

    // Update organization with owner and save within transaction
    organization.ownerId = user._id;
    await organization.save({ session });

    // Create initial subscription (trial period) within transaction
    const trialDays = 14;
    const trialEndsAt = new Date();
    trialEndsAt.setDate(trialEndsAt.getDate() + trialDays);

    await Subscription.create([{
      orgId: organization._id,
      planId: defaultPlan._id,
      status: "trialing",
      startDate: new Date(),
      billingPeriod: "monthly",
      trialEndsAt: trialEndsAt,
    }], { session });

    // Commit the transaction - all documents saved together
    await session.commitTransaction();
    session.endSession();

    // Generate JWT token with globalRole
    const token = jwt.sign(
      {
        id: user._id,
        orgId: user.orgId,
        role: user.role,
        globalRole: user.globalRole || "user",
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "1h",
      }
    );

    res.status(201).json({
      message: "User registered successfully",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        accountType: user.accountType,
        role: user.role,
        globalRole: user.globalRole || "user",
      },
      organization: {
        id: organization._id,
        name: organization.name,
        type: organization.type,
      },
    });
  } catch (err) {
    // Abort transaction on any error - ensures no partial data is saved
    await session.abortTransaction();
    session.endSession();
    
    console.error("REGISTRATION ERROR:", err);
    
    // Log to file
    const fs = require('fs');
    const path = require('path');
    const logPath = path.join(__dirname, '../server-error.log');
    const logEntry = {
      timestamp: new Date().toISOString(),
      type: "REGISTRATION_ERROR",
      message: err.message,
      stack: err.stack,
      requestBody: { ...req.body, password: '[REDACTED]', confirmPassword: '[REDACTED]' }
    };
    try {
      fs.appendFileSync(logPath, JSON.stringify(logEntry, null, 2) + '\n---\n');
    } catch (e) {
      console.error("Failed to write log", e); 
    }
    
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email })
      .select("+password")
      .populate({
        path: "orgId",
        populate: { path: "currentPlanId" },
      });

    if (!user) {
      const err = new Error("The email or password you entered is incorrect. Please try again.");
      err.statusCode = 401;
      return next(err);
    }

    const comparePassword = await bcrypt.compare(password, user.password);
    if (!comparePassword) {
      const err = new Error("The email or password you entered is incorrect. Please try again.");
      err.statusCode = 401;
      return next(err);
    }

    const token = jwt.sign(
      {
        id: user._id,
        orgId: user.orgId._id,
        role: user.role,
        globalRole: user.globalRole || "user",
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "1h",
      }
    );

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        accountType: user.accountType,
        role: user.role,
        globalRole: user.globalRole || "user",
      },
      organization: {
        id: user.orgId._id,
        name: user.orgId.name,
        type: user.orgId.type,
        plan: user.orgId.currentPlanId,
      },
    });
  } catch (err) {
    next(err);
  }
}

async function me(req, res, next) {
  try {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const organization = req.user.orgId;
    const plan = organization?.currentPlanId;

    res.json({
      user: {
        id: req.user._id,
        name: req.user.name,
        email: req.user.email,
        role: req.user.role,
        accountType: req.user.accountType,
        globalRole: req.user.globalRole || "user",
      },
      organization: organization
        ? {
            id: organization._id,
            name: organization.name,
            type: organization.type,
            plan: plan
              ? {
                  id: plan._id,
                  name: plan.name,
                  code: plan.code,
                  priceMonthly: plan.priceMonthly,
                  description: plan.description,
                  limits: plan.limits,
                  features: plan.features,
                }
              : undefined,
          }
        : null,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { register, login, me };
