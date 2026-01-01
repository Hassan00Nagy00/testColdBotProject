const User = require("../Models/user");
const authenticate = require("./authMiddleware");

/**
 * Middleware to require system admin access
 * Must be used after authenticate middleware
 * Fetches user from DB to verify globalRole (prevents stale tokens)
 */
async function requireSystemAdmin(req, res, next) {
  try {
    // First ensure user is authenticated
    if (!req.user || !req.user._id) {
      return res.status(401).json({ message: "Authentication required" });
    }

    // Fetch fresh user from database to verify globalRole
    // This prevents using stale tokens if admin role was revoked
    const user = await User.findById(req.user._id).select("globalRole");

    if (!user) {
      return res.status(401).json({ message: "User not found" });
    }

    if (user.globalRole !== "system_admin") {
      return res.status(403).json({
        message: "System administrator access required",
      });
    }

    // Attach flag for downstream middleware/controllers
    req.systemAdmin = true;
    next();
  } catch (error) {
    console.error("System admin middleware error:", error);
    return res.status(500).json({ message: "Internal server error" });
  }
}

/**
 * Combined middleware: authenticate + require system admin
 * Use this for admin routes
 */
const requireSystemAdminAccess = [authenticate, requireSystemAdmin];

module.exports = {
  requireSystemAdmin,
  requireSystemAdminAccess,
};
