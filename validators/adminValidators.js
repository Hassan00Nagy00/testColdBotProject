const Joi = require("joi");

const setGlobalRoleSchema = Joi.object({
  globalRole: Joi.string().valid("user", "system_admin").required(),
});

const changeOrgPlanSchema = Joi.object({
  planId: Joi.string().required(),
});

const createPlanSchema = Joi.object({
  name: Joi.string().min(2).max(100).required(),
  code: Joi.string().min(2).max(50).lowercase().required(),
  priceMonthly: Joi.number().min(0).required(),
  description: Joi.string().min(10).max(500).required(),
  limits: Joi.object({
    maxAgents: Joi.number().min(0).default(0),
    maxUsers: Joi.number().min(1).required(),
    dailyCallLimit: Joi.number().min(0).required(),
    maxConcurrentCalls: Joi.number().min(0).default(0),
    maxMinutesPerMonth: Joi.number().min(0).default(0),
    maxPhoneNumbers: Joi.number().min(0).default(0),
  }).required(),
  features: Joi.array().items(Joi.string().trim()).default([]),
  isActive: Joi.boolean().default(true),
});

const updatePlanSchema = Joi.object({
  name: Joi.string().min(2).max(100),
  code: Joi.string().min(2).max(50).lowercase(),
  priceMonthly: Joi.number().min(0),
  description: Joi.string().min(10).max(500),
  limits: Joi.object({
    maxAgents: Joi.number().min(0),
    maxUsers: Joi.number().min(1),
    dailyCallLimit: Joi.number().min(0),
    maxConcurrentCalls: Joi.number().min(0),
    maxMinutesPerMonth: Joi.number().min(0),
    maxPhoneNumbers: Joi.number().min(0),
  }),
  features: Joi.array().items(Joi.string().trim()),
  isActive: Joi.boolean(),
}).min(1); // At least one field must be provided

const queryParamsSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  search: Joi.string().trim().max(100).allow(""),
});

const updateUserSchema = Joi.object({
  name: Joi.string().min(2).max(100),
  email: Joi.string().email(),
  role: Joi.string().valid("owner", "admin", "member"),
  globalRole: Joi.string().valid("user", "system_admin"),
  password: Joi.string().min(8).max(100),
}).min(1);

const auditLogQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  actorUserId: Joi.string(),
  action: Joi.string().trim(),
  targetType: Joi.string().trim(),
  startDate: Joi.date().iso(),
  endDate: Joi.date().iso().min(Joi.ref("startDate")),
});

const updateOrganizationSchema = Joi.object({
  name: Joi.string().min(2).max(100),
  type: Joi.string().valid("individual", "team"),
  status: Joi.string().valid("active", "inactive", "suspended"),
}).min(1);

module.exports = {
  setGlobalRoleSchema,
  changeOrgPlanSchema,
  createPlanSchema,
  updatePlanSchema,
  queryParamsSchema,
  auditLogQuerySchema,
  updateUserSchema,
  updateOrganizationSchema,
};
