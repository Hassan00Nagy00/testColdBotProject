const express = require("express");
const router = express.Router();
const emailController = require("../Controllers/emailController");

router.post("/send-otp", emailController.sendOTP);
router.post("/verify-otp", emailController.verifyOTP);
router.post("/send-payment-confirmation", emailController.sendPaymentConfirmation);

module.exports = router;
