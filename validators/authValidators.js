const Joi = require("joi");

const passwordPattern = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).+$/;

const registerSchema = Joi.object({
  name: Joi.string()
    .min(2)
    .max(25)
    .required()
    .messages({
      "string.empty": "Please enter your name.",
      "string.min": "Name must be at least 2 characters.",
      "string.max": "Name cannot exceed 25 characters.",
      "any.required": "Please enter your name.",
    }),
  email: Joi.string()
    .email()
    .required()
    .messages({
      "string.empty": "Please enter your email address.",
      "string.email": "Please enter a valid email address.",
      "any.required": "Please enter your email address.",
    }),
  password: Joi.string()
    .min(8)
    .max(64)
    .pattern(passwordPattern)
    .required()
    .messages({
      "string.empty": "Please enter a password.",
      "string.pattern.base":
        "Password must include uppercase, lowercase, number, and special character.",
      "string.min": "Password must be at least 8 characters.",
      "string.max": "Password cannot exceed 64 characters.",
      "any.required": "Please enter a password.",
    }),
  confirmPassword: Joi.string()
    .valid(Joi.ref("password"))
    .required()
    .messages({
      "string.empty": "Please confirm your password.",
      "any.only": "Passwords do not match.",
      "any.required": "Please confirm your password.",
    }),
  accountType: Joi.string()
    .valid("individual", "organization")
    .default("individual")
    .messages({
      "any.only": "Please select a valid account type.",
    }),
  organizationName: Joi.string()
    .min(2)
    .max(100)
    .when("accountType", {
      is: "organization",
      then: Joi.required(),
      otherwise: Joi.optional(),
    })
    .messages({
      "string.empty": "Please enter your organization name.",
      "string.min": "Organization name must be at least 2 characters.",
      "string.max": "Organization name cannot exceed 100 characters.",
      "any.required": "Please enter your organization name.",
    }),
  globalRole: Joi.forbidden(),
}).unknown(false);

const loginSchema = Joi.object({
  email: Joi.string()
    .email()
    .required()
    .messages({
      "string.empty": "Please enter your email address.",
      "string.email": "Please enter a valid email address.",
      "any.required": "Please enter your email address.",
    }),
  password: Joi.string()
    .required()
    .messages({
      "string.empty": "Please enter your password.",
      "any.required": "Please enter your password.",
    }),
});

module.exports = { registerSchema, loginSchema };
