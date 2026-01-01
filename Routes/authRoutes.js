const express = require("express");
const { register, login, me } = require("../Controllers/authController");
const validate = require("../Middlewares/validateRequest");
const { registerSchema, loginSchema } = require("../validators/authValidators");
const authMiddleware = require("../Middlewares/authMiddleware");
const { strictRateLimiter } = require("../Middlewares/rateLimiter");

const router = express.Router();

router.post("/register", strictRateLimiter, validate(registerSchema), register);
router.post("/login", strictRateLimiter, validate(loginSchema), login);
router.get("/me", authMiddleware, me);

module.exports = router;
