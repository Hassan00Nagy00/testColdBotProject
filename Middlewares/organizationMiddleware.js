const User = require("../Models/user");

/**
 * Middleware to load user's organization data and attach to request
 * Use after authMiddleware to get full user context with organization
 */
async function loadUserOrganization(req, res, next) {
  try {
    const user = await User.findById(req.user.id).populate({
      path: "orgId",
      populate: { path: "currentPlanId" },
    });

    if (!user || !user.orgId) {
      const err = new Error("Organization not found");
      err.statusCode = 404;
      return next(err);
    }

    req.user.organization = user.orgId;
    req.user.role = user.role;
    req.user.accountType = user.accountType;

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Middleware to check if user has required role in their organization
 * @param {Array<string>} allowedRoles - Array of allowed roles (e.g., ['owner', 'admin'])
 */
function requireRole(allowedRoles) {
  return async (req, res, next) => {
    try {
      const user = await User.findById(req.user.id);

      if (!user) {
        const err = new Error("User not found");
        err.statusCode = 404;
        return next(err);
      }

      if (!allowedRoles.includes(user.role)) {
        const err = new Error(
          `Access denied. Required role: ${allowedRoles.join(" or ")}`
        );
        err.statusCode = 403;
        return next(err);
      }

      req.user.role = user.role;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Middleware to check if organization is team type (not individual)
 * Use this to protect team-only features
 */
async function requireTeamOrganization(req, res, next) {
  try {
    const user = await User.findById(req.user.id).populate("orgId");

    if (!user || !user.orgId) {
      const err = new Error("Organization not found");
      err.statusCode = 404;
      return next(err);
    }

    if (user.orgId.type !== "team") {
      const err = new Error(
        "This feature is only available for team organizations"
      );
      err.statusCode = 403;
      return next(err);
    }

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Middleware to check if organization has not exceeded plan limits
 * @param {string} limitType - The limit to check (e.g., 'maxAgents', 'dailyCallLimit')
 * @param {number} currentUsage - Current usage count
 */
function checkPlanLimit(limitType) {
  return async (req, res, next) => {
    try {
      const Subscription = require("../Models/subscribtion");
      const user = await User.findById(req.user.id);

      if (!user || !user.orgId) {
        const err = new Error("Organization not found");
        err.statusCode = 404;
        return next(err);
      }

      const subscription = await Subscription.findOne({
        orgId: user.orgId,
        status: { $in: ["trialing", "active"] },
      }).populate("planId");

      if (!subscription || !subscription.planId) {
        const err = new Error("No active subscription found");
        err.statusCode = 403;
        return next(err);
      }

      // Store plan limits in request for use in route handlers
      req.planLimits = subscription.planId.limits;

      next();
    } catch (err) {
      next(err);
    }
  };
}

module.exports = {
  loadUserOrganization,
  requireRole,
  requireTeamOrganization,
  checkPlanLimit,
};
