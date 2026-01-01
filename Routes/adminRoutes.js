const express = require("express");
const router = express.Router();
const {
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
} = require("../Controllers/adminController");
const {
  requireSystemAdminAccess,
} = require("../Middlewares/systemAdminMiddleware");
const { attachAuditHelpers } = require("../Middlewares/auditMiddleware");
const {
  adminRateLimiter,
  strictRateLimiter,
} = require("../Middlewares/rateLimiter");
const validate = require("../Middlewares/validateRequest");
const {
  setGlobalRoleSchema,
  changeOrgPlanSchema,
  createPlanSchema,
  updatePlanSchema,
  queryParamsSchema,
  auditLogQuerySchema,
  updateUserSchema,
  updateOrganizationSchema,
} = require("../validators/adminValidators");

// Apply rate limiting to all admin routes
// router.use(adminRateLimiter);

// All admin routes require system admin access and audit helpers
router.use(requireSystemAdminAccess);
router.use(attachAuditHelpers);

// User management
router.get("/users", validate(queryParamsSchema, "query"), getUsers);
router.patch("/users/:id", validate(updateUserSchema), updateUser);
router.patch(
  "/users/:id/global-role",
  strictRateLimiter,
  validate(setGlobalRoleSchema),
  setGlobalRole
);

// Organization management
router.get("/orgs", validate(queryParamsSchema, "query"), getOrganizations);
router.patch("/orgs/:id", validate(updateOrganizationSchema), updateOrganization);
router.patch(
  "/orgs/:id/plan",
  strictRateLimiter,
  validate(changeOrgPlanSchema),
  changeOrgPlan
);

// Approve or reject plan change requests
router.post("/orgs/:id/approve-plan-change", approvePlanChange);
router.post("/orgs/:id/reject-plan-change", rejectPlanChange);

// Plan management
router.get("/plans", getPlans);
router.post("/plans", validate(createPlanSchema), createPlan);
router.patch("/plans/:id", validate(updatePlanSchema), updatePlan);
router.post("/plans/:id/activate", activatePlan);
router.post("/plans/:id/deactivate", deactivatePlan);

// Audit logs
router.get("/audit-logs", validate(auditLogQuerySchema, "query"), getAuditLogs);

// Impersonation
router.post("/impersonate/:userId", strictRateLimiter, startImpersonation);
router.post("/impersonate/stop", stopImpersonation);

module.exports = router;
