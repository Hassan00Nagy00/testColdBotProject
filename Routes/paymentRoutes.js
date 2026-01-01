const express = require("express");
const router = express.Router();
const paymentController = require("../Controllers/paymentController");
const authenticate = require("../Middlewares/authMiddleware");

// Public routes (webhook doesn't require auth)
router.post("/webhook", paymentController.handleWebhook);

// Protected routes (require authentication)
router.use(authenticate);

// Create payment session
router.post("/create-session", paymentController.createPaymentSession);

// Get payment session status
router.get("/session/:sessionId", paymentController.getPaymentSession);

// Verify payment by order ID
router.get("/verify/:orderId", paymentController.verifyPayment);

// Get payment history
router.get("/history", paymentController.getPaymentHistory);

// Get available plans
router.get("/plans", paymentController.getAvailablePlans);

module.exports = router;
