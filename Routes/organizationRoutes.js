const express = require("express");
const router = express.Router();
const {
  getOrganization,
  inviteMember,
  removeMember,
  updateMemberRole,
  updateMember,
  updateOrganization,
  createInvitation,
  getInvitation,
  acceptInvitation,
  requestPlanChange,
  cancelPlanChange,
} = require("../Controllers/organizationController");
const authMiddleware = require("../Middlewares/authMiddleware");

// All routes require authentication
router.use(authMiddleware);

// Get current user's organization details
router.get("/", getOrganization);

// Update organization details
router.patch("/", updateOrganization);

// Create invitation link
router.post("/invitations", createInvitation);

// Get invitation details
router.get("/invitations/:token", getInvitation);

// Accept invitation
router.post("/invitations/accept", acceptInvitation);

// Invite member to organization (Email)
router.post("/members/invite", inviteMember);

// Remove member from organization
router.delete("/members/:memberId", removeMember);

// Update member role
router.patch("/members/:memberId/role", updateMemberRole);

// Request plan change
router.post("/request-plan-change", requestPlanChange);

// Cancel plan change request
router.post("/cancel-plan-change", cancelPlanChange);

module.exports = router;
