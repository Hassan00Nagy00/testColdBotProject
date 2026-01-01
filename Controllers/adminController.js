const User = require("../Models/user");
const Organization = require("../Models/organization");
const Plan = require("../Models/plan");
const Subscription = require("../Models/subscribtion");
const AuditLog = require("../Models/auditLog");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");

/**
 * GET /admin/users
 * List all users with pagination and search
 */
async function getUsers(req, res, next) {
  try {
    const { page = 1, limit = 20, search = "" } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const query = {};
    if (search) {
      query.email = { $regex: search, $options: "i" };
    }

    const users = await User.find(query)
      .select("-password")
      .populate("orgId", "name type")
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 });

    const total = await User.countDocuments(query);

    // Audit log
    await req.auditLog(
      "ADMIN_LIST_USERS",
      "User",
      "multiple",
      { search, page, limit },
      "success"
    );

    res.json({
      users,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_LIST_USERS",
      "User",
      "multiple",
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

/**
 * PATCH /admin/users/:id
 * Update a user's details
 */
async function updateUser(req, res, next) {
  try {
    const { id } = req.params;
    const updateData = req.body;

    const user = await User.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Prevent email conflicts
    if (updateData.email && updateData.email !== user.email) {
      const existingUser = await User.findOne({ email: updateData.email });
      if (existingUser) {
        return res.status(409).json({ message: "Email already in use" });
      }
    }

    // Hash password if provided
    if (updateData.password) {
      updateData.password = await bcrypt.hash(updateData.password, 10);
    }

    Object.assign(user, updateData);
    await user.save();

    // Audit log
    await req.auditLog(
      "ADMIN_UPDATE_USER",
      "User",
      id,
      {
        userId: id,
        updatedFields: Object.keys(updateData),
      },
      "success"
    );

    res.json({
      message: "User updated successfully",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        globalRole: user.globalRole,
      },
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_UPDATE_USER",
      "User",
      req.params.id,
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

/**
 * PATCH /admin/users/:id/global-role
 * Set global role for a user
 */
async function setGlobalRole(req, res, next) {
  try {
    const { id } = req.params;
    const { globalRole } = req.body;

    const targetUser = await User.findById(id);
    if (!targetUser) {
      return res.status(404).json({ message: "User not found" });
    }

    // Prevent self-demotion unless another system_admin exists
    if (
      req.user._id.toString() === id &&
      globalRole === "user" &&
      targetUser.globalRole === "system_admin"
    ) {
      const otherAdmins = await User.countDocuments({
        globalRole: "system_admin",
        _id: { $ne: id },
      });

      if (otherAdmins === 0) {
        return res.status(400).json({
          message:
            "Cannot remove system admin role. At least one system admin must exist.",
        });
      }
    }

    const oldRole = targetUser.globalRole;
    targetUser.globalRole = globalRole;
    await targetUser.save();

    // Audit log
    await req.auditLog(
      "ADMIN_SET_GLOBAL_ROLE",
      "User",
      id,
      {
        userId: id,
        oldRole,
        newRole: globalRole,
        targetEmail: targetUser.email,
      },
      "success"
    );

    res.json({
      message: "Global role updated successfully",
      user: {
        id: targetUser._id,
        email: targetUser.email,
        globalRole: targetUser.globalRole,
      },
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_SET_GLOBAL_ROLE",
      "User",
      req.params.id,
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

/**
 * GET /admin/orgs
 * List all organizations with pagination and search
 */
async function getOrganizations(req, res, next) {
  try {
    const { page = 1, limit = 20, search = "" } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const query = {};
    if (search) {
      query.name = { $regex: search, $options: "i" };
    }

    const orgs = await Organization.find(query)
      .populate("currentPlanId", "name code priceMonthly")
      .populate("ownerId", "name email")
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 });

    const total = await Organization.countDocuments(query);

    // Audit log
    await req.auditLog(
      "ADMIN_LIST_ORGS",
      "Organization",
      "multiple",
      { search, page, limit },
      "success"
    );

    res.json({
      organizations: orgs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_LIST_ORGS",
      "Organization",
      "multiple",
      { error: error.message },
      "fail"
    );
    next(error);
  }
}
async function updateOrganization(req, res, next) {
  try {
    const { id } = req.params;
    const updateData = req.body;

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ message: "Organization not found" });
    }

    Object.assign(org, updateData);
    await org.save();

    await req.auditLog(
      "ADMIN_UPDATE_ORG",
      "Organization",
      id,
      {
        orgId: id,
        updatedFields: Object.keys(updateData),
      },
      "success"
    );

    res.json({
      message: "Organization updated successfully",
      organization: org,
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_UPDATE_ORG",
      "Organization",
      req.params.id,
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

/**
 * PATCH /admin/orgs/:id/plan
 * Change organization's plan
 */
async function changeOrgPlan(req, res, next) {
  try {
    const { id } = req.params;
    const { planId } = req.body;

    const org = await Organization.findById(id);
    if (!org) {
      return res.status(404).json({ message: "Organization not found" });
    }

    const plan = await Plan.findById(planId);
    if (!plan) {
      return res.status(404).json({ message: "Plan not found" });
    }

    if (!plan.isActive) {
      return res.status(400).json({ message: "Plan is not active" });
    }

    const oldPlanId = org.currentPlanId;
    org.currentPlanId = planId;
    await org.save();

    // Update or create subscription
    const existingSubscription = await Subscription.findOne({
      orgId: id,
      status: { $in: ["trialing", "active", "past_due"] },
    });

    if (existingSubscription) {
      existingSubscription.planId = planId;
      existingSubscription.status = "active";
      await existingSubscription.save();
    } else {
      // Create new subscription
      await Subscription.create({
        orgId: id,
        planId: planId,
        status: "active",
        startDate: new Date(),
        billingPeriod: "monthly",
      });
    }

    // Audit log
    await req.auditLog(
      "ADMIN_CHANGE_ORG_PLAN",
      "Organization",
      id,
      {
        orgId: id,
        orgName: org.name,
        oldPlanId: oldPlanId?.toString(),
        newPlanId: planId,
        planName: plan.name,
      },
      "success"
    );

    res.json({
      message: "Organization plan updated successfully",
      organization: {
        id: org._id,
        name: org.name,
        currentPlanId: org.currentPlanId,
      },
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_CHANGE_ORG_PLAN",
      "Organization",
      req.params.id,
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

/**
 * POST /admin/plans
 * Create a new plan
 */
async function createPlan(req, res, next) {
  try {
    const planData = req.body;

    // Check if code already exists
    const existingPlan = await Plan.findOne({ code: planData.code });
    if (existingPlan) {
      return res.status(409).json({ message: "Plan code already exists" });
    }

    const plan = await Plan.create(planData);

    // Audit log
    await req.auditLog(
      "ADMIN_CREATE_PLAN",
      "Plan",
      plan._id.toString(),
      {
        planId: plan._id.toString(),
        planName: plan.name,
        planCode: plan.code,
        priceMonthly: plan.priceMonthly,
      },
      "success"
    );

    res.status(201).json({
      message: "Plan created successfully",
      plan,
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_CREATE_PLAN",
      "Plan",
      "new",
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

/**
 * PATCH /admin/plans/:id
 * Update a plan
 */
async function updatePlan(req, res, next) {
  try {
    const { id } = req.params;
    const updateData = req.body;

    // If code is being updated, check for conflicts with other plans
    if (updateData.code) {
      const existingPlan = await Plan.findOne({
        code: updateData.code,
        _id: { $ne: id },
      });
      if (existingPlan) {
        return res.status(409).json({ message: "Plan code already exists" });
      }
    }

    // Handle nested limits update properly to merge instead of replace
    let updateQuery = {};
    if (updateData.limits) {
      // Merge limits fields individually to avoid replacing entire limits object
      for (const [key, value] of Object.entries(updateData.limits)) {
        updateQuery[`limits.${key}`] = value;
      }
      delete updateData.limits;
    }

    // Merge remaining top-level fields
    updateQuery = { ...updateQuery, ...updateData };

    // Use findByIdAndUpdate with $set for proper nested updates
    const updatedPlan = await Plan.findByIdAndUpdate(
      id,
      { $set: updateQuery },
      { new: true, runValidators: true }
    );

    if (!updatedPlan) {
      return res.status(404).json({ message: "Plan not found" });
    }

    // Audit log
    await req.auditLog(
      "ADMIN_UPDATE_PLAN",
      "Plan",
      id,
      {
        planId: id,
        planName: updatedPlan.name,
        updates: Object.keys(updateData),
      },
      "success"
    );

    res.json({
      message: "Plan updated successfully",
      plan: updatedPlan,
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_UPDATE_PLAN",
      "Plan",
      req.params.id,
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

/**
 * POST /admin/plans/:id/activate
 * Activate a plan
 */
async function activatePlan(req, res, next) {
  try {
    const { id } = req.params;

    // Use findByIdAndUpdate for atomic update
    const updatedPlan = await Plan.findByIdAndUpdate(
      id,
      { isActive: true },
      { new: true }
    );

    if (!updatedPlan) {
      return res.status(404).json({ message: "Plan not found" });
    }

    // Audit log
    await req.auditLog(
      "ADMIN_ACTIVATE_PLAN",
      "Plan",
      id,
      {
        planId: id,
        planName: updatedPlan.name,
      },
      "success"
    );

    res.json({
      message: "Plan activated successfully",
      plan: updatedPlan,
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_ACTIVATE_PLAN",
      "Plan",
      req.params.id,
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

/**
 * POST /admin/plans/:id/deactivate
 * Deactivate a plan
 */
async function deactivatePlan(req, res, next) {
  try {
    const { id } = req.params;

    // Use findByIdAndUpdate for atomic update
    const updatedPlan = await Plan.findByIdAndUpdate(
      id,
      { isActive: false },
      { new: true }
    );

    if (!updatedPlan) {
      return res.status(404).json({ message: "Plan not found" });
    }

    // Audit log
    await req.auditLog(
      "ADMIN_DEACTIVATE_PLAN",
      "Plan",
      id,
      {
        planId: id,
        planName: updatedPlan.name,
      },
      "success"
    );

    res.json({
      message: "Plan deactivated successfully",
      plan: updatedPlan,
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_DEACTIVATE_PLAN",
      "Plan",
      req.params.id,
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

/**
 * GET /admin/audit-logs
 * Get audit logs with filters
 */
async function getAuditLogs(req, res, next) {
  try {
    const {
      page = 1,
      limit = 20,
      actorUserId,
      action,
      targetType,
      startDate,
      endDate,
    } = req.query;

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const query = {};

    if (actorUserId) {
      query.actorUserId = actorUserId;
    }

    if (action) {
      query.action = { $regex: action, $options: "i" };
    }

    if (targetType) {
      query.targetType = targetType;
    }

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) {
        query.createdAt.$gte = new Date(startDate);
      }
      if (endDate) {
        query.createdAt.$lte = new Date(endDate);
      }
    }

    const logs = await AuditLog.find(query)
      .populate("actorUserId", "name email")
      .populate("actorOrgId", "name")
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 });

    const total = await AuditLog.countDocuments(query);

    // Audit log (meta-audit)
    await req.auditLog(
      "ADMIN_VIEW_AUDIT_LOGS",
      "AuditLog",
      "multiple",
      { filters: Object.keys(query) },
      "success"
    );

    res.json({
      logs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_VIEW_AUDIT_LOGS",
      "AuditLog",
      "multiple",
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

/**
 * POST /admin/impersonate/:userId
 * Start impersonating a user
 */
async function startImpersonation(req, res, next) {
  try {
    const { userId } = req.params;

    const targetUser = await User.findById(userId).populate(
      "orgId",
      "name type currentPlanId"
    );

    if (!targetUser) {
      return res.status(404).json({ message: "User not found" });
    }

    // Generate short-lived impersonation token (5-10 minutes)
    const impersonationToken = jwt.sign(
      {
        userId: targetUser._id,
        orgId: targetUser.orgId?._id,
        role: targetUser.role,
        globalRole: targetUser.globalRole || "user",
        isImpersonated: true,
        impersonatedBy: req.user._id,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "10m", // 10 minutes
      }
    );

    // Audit log
    await req.auditLog(
      "ADMIN_IMPERSONATE_START",
      "User",
      userId,
      {
        targetUserId: userId,
        targetEmail: targetUser.email,
        targetOrgId: targetUser.orgId?._id?.toString(),
      },
      "success"
    );

    res.json({
      message: "Impersonation started",
      token: impersonationToken,
      expiresIn: "10m",
      targetUser: {
        id: targetUser._id,
        name: targetUser.name,
        email: targetUser.email,
        role: targetUser.role,
      },
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_IMPERSONATE_START",
      "User",
      req.params.userId,
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

/**
 * POST /admin/impersonate/stop
 * Stop impersonation (optional endpoint)
 */
async function stopImpersonation(req, res, next) {
  try {
    // This endpoint is mainly for logging purposes
    // Frontend can simply delete the token

    await req.auditLog(
      "ADMIN_IMPERSONATE_STOP",
      "User",
      req.user._id.toString(),
      {
        impersonatedUserId: req.user._id.toString(),
      },
      "success"
    );

    res.json({
      message: "Impersonation stopped",
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_IMPERSONATE_STOP",
      "User",
      req.user?._id?.toString() || "unknown",
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

/**
 * GET /admin/plans
 * List all plans
 */
async function getPlans(req, res, next) {
  try {
    const plans = await Plan.find({}).sort({ name: 1 });

    await req.auditLog("ADMIN_LIST_PLANS", "Plan", "multiple", {}, "success");

    res.json({ plans });
  } catch (error) {
    await req.auditLog(
      "ADMIN_LIST_PLANS",
      "Plan",
      "multiple",
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

async function approvePlanChange(req, res, next) {
  try {
    const { id } = req.params;
    const org = await Organization.findById(id);

    if (!org) {
      return res.status(404).json({ message: "Organization not found" });
    }

    if (org.planChangeStatus !== "pending" || !org.planChangeRequest) {
      return res.status(400).json({ message: "No pending plan change request found" });
    }

    org.type = org.planChangeRequest;
    org.planChangeRequest = null;
    org.planChangeStatus = "approved";
    await org.save();

    await req.auditLog(
      "ADMIN_APPROVE_PLAN_CHANGE",
      "Organization",
      id,
      { orgId: id, orgName: org.name, newPlan: org.type },
      "success"
    );

    res.json({
      message: "Plan change approved successfully",
      organization: org,
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_APPROVE_PLAN_CHANGE",
      "Organization",
      req.params.id,
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

async function rejectPlanChange(req, res, next) {
  try {
    const { id } = req.params;
    const org = await Organization.findById(id);

    if (!org) {
      return res.status(404).json({ message: "Organization not found" });
    }

    if (org.planChangeStatus !== "pending") {
      return res.status(400).json({ message: "No pending plan change request found" });
    }

    org.planChangeRequest = null;
    org.planChangeStatus = "rejected";
    await org.save();

    await req.auditLog(
      "ADMIN_REJECT_PLAN_CHANGE",
      "Organization",
      id,
      { orgId: id, orgName: org.name },
      "success"
    );

    res.json({
      message: "Plan change rejected successfully",
      organization: org,
    });
  } catch (error) {
    await req.auditLog(
      "ADMIN_REJECT_PLAN_CHANGE",
      "Organization",
      req.params.id,
      { error: error.message },
      "fail"
    );
    next(error);
  }
}

module.exports = {
  getUsers,
  updateUser,
  setGlobalRole,
  getOrganizations,
  updateOrganization,
  changeOrgPlan,
  createPlan,
  updatePlan,
  activatePlan,
  deactivatePlan,
  getAuditLogs,
  startImpersonation,
  stopImpersonation,
  getPlans,
  approvePlanChange,
  rejectPlanChange,
};
