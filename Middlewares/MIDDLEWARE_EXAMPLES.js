/**
 * Example usage of organization middleware in routes
 */

const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/authMiddleware");
const {
  loadUserOrganization,
  requireRole,
  requireTeamOrganization,
  checkPlanLimit,
} = require("../middleware/organizationMiddleware");

// Example: Protected route that needs organization context
router.get(
  "/dashboard",
  authMiddleware,
  loadUserOrganization,
  async (req, res) => {
    // req.user.organization is now available with full plan details
    res.json({
      organization: req.user.organization,
      plan: req.user.organization.currentPlanId,
      userRole: req.user.role,
    });
  }
);

// Example: Owner-only route
router.delete(
  "/delete-organization",
  authMiddleware,
  requireRole(["owner"]),
  async (req, res) => {
    // Only owners can access this
    res.json({ message: "Organization deleted" });
  }
);

// Example: Admin or owner route
router.post(
  "/settings",
  authMiddleware,
  requireRole(["owner", "admin"]),
  async (req, res) => {
    // Owners and admins can access this
    res.json({ message: "Settings updated" });
  }
);

// Example: Team-only feature
router.post(
  "/team-feature",
  authMiddleware,
  requireTeamOrganization,
  async (req, res) => {
    // Only team organizations (not individual) can access
    res.json({ message: "Team feature accessed" });
  }
);

// Example: Check plan limits before creating resource
router.post(
  "/agents",
  authMiddleware,
  checkPlanLimit("maxAgents"),
  async (req, res) => {
    // req.planLimits is now available
    const Agent = require("../Models/agent");
    const User = require("../Models/user");

    const user = await User.findById(req.user.id);
    const currentAgents = await Agent.countDocuments({ orgId: user.orgId });

    if (currentAgents >= req.planLimits.maxAgents) {
      return res.status(403).json({
        error: `Plan limit reached. Maximum ${req.planLimits.maxAgents} agents allowed.`,
      });
    }

    // Create agent...
    res.json({ message: "Agent created" });
  }
);

// Example: Combining multiple middleware
router.post(
  "/advanced-feature",
  authMiddleware, // 1. Verify JWT
  requireRole(["owner", "admin"]), // 2. Check role
  requireTeamOrganization, // 3. Ensure team org
  checkPlanLimit("maxAgents"), // 4. Load plan limits
  async (req, res) => {
    // All checks passed
    res.json({ message: "Advanced feature accessed" });
  }
);

module.exports = router;
