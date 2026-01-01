const Payment = require("../Models/payment");
const Plan = require("../Models/plan");
const Subscription = require("../Models/subscribtion");
const Organization = require("../Models/organization");
const crypto = require("crypto");

// Kashier configuration
const KASHIER_CONFIG = {
  // Legacy Payment UI uses the same base URL for test and live
  // The mode parameter in the URL determines test vs live
  PAYMENT_URL: "https://payments.kashier.io",
};

/**
 * Generate a unique order ID
 */
const generateOrderId = () => {
  const timestamp = Date.now().toString(36);
  const randomStr = Math.random().toString(36).substring(2, 8);
  return `ORD-${timestamp}-${randomStr}`.toUpperCase();
};

/**
 * Generate Kashier order hash
 * Hash format: HMAC-SHA256 of "/?payment=mid.orderId.amount.currency"
 */
const generateKashierHash = (merchantId, amount, currency, orderId, apiKey) => {
  const path = `/?payment=${merchantId}.${orderId}.${amount}.${currency}`;
  const hash = crypto.createHmac('sha256', apiKey).update(path).digest('hex');
  return hash;
};

/**
 * Create a payment session with Kashier
 * POST /api/payment/create-session
 */
exports.createPaymentSession = async (req, res, next) => {
  try {
    const { planId, billingPeriod = "monthly" } = req.body;
    const userId = req.user._id;
    const orgId = req.user.orgId;

    // Validate plan exists
    const plan = await Plan.findById(planId);
    if (!plan) {
      const error = new Error("Plan not found");
      error.statusCode = 404;
      throw error;
    }

    // Calculate amount based on billing period
    const amount = billingPeriod === "yearly" 
      ? (plan.priceMonthly * 12 * 0.8).toFixed(2) // 20% discount for yearly
      : plan.priceMonthly.toFixed(2);

    // Generate unique order ID
    const orderId = generateOrderId();
    
    // Prepare session expiration (30 minutes from now)
    const expireAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

    // Check if plan is free
    if (parseFloat(amount) <= 0) {
      // Create a "free" payment record for history
      const payment = await Payment.create({
        orgId,
        userId,
        planId,
        sessionId: `FREE-${orderId}`,
        orderId,
        amount: 0,
        currency: process.env.KASHIER_CURRENCY || "EGP",
        status: "success",
        paymentMethod: "free",
        metaData: {
          billingPeriod,
          planName: plan.name,
        },
      });

      // Activate subscription immediately
      await activateSubscription(payment);

      return res.status(201).json({
        success: true,
        message: "Subscription activated successfully",
        data: {
          sessionId: payment.sessionId,
          sessionUrl: `${process.env.CLIENT_URL || "http://localhost:5173"}/payment/callback?orderId=${orderId}&status=SUCCESS`, // Fake callback for consistent UX
          orderId,
          amount: 0,
          currency: process.env.KASHIER_CURRENCY || "EGP",
          expiresAt: expireAt,
          paymentId: payment._id,
        },
      });
    }

    // Get configuration from environment
    const merchantId = process.env.KASHIER_MERCHANT_ID;
    const apiKey = process.env.KASHIER_API_KEY;
    const mode = process.env.KASHIER_MODE || "test";
    const currency = process.env.KASHIER_CURRENCY || "EGP";

    if (!merchantId || !apiKey) {
      throw new Error("Kashier configuration missing: merchantId or apiKey");
    }

    // Use simpler order ID format for test mode (Kashier test doesn't like complex IDs)
    const isTestMode = mode === "test";
    const finalOrderId = isTestMode ? `ORD-${Date.now()}` : orderId;
    const formattedAmount = parseFloat(amount).toFixed(2);

    // Generate hash using Kashier's format
    const hash = generateKashierHash(merchantId, formattedAmount, currency, finalOrderId, apiKey);

    // Build base payment URL
    const baseUrl = "https://payments.kashier.io/";
    let paymentUrl = `${baseUrl}?merchantId=${merchantId}&orderId=${finalOrderId}&amount=${formattedAmount}&currency=${currency}&hash=${hash}&mode=${mode}&display=en&redirectMethod=get`;

    // Add merchant redirect (success URL)
    const merchantRedirect = 
      process.env.KASHIER_WEBHOOK_REDIRECT_URL_SUCCESS ||
      `${process.env.CLIENT_URL || "http://localhost:5173"}/payment/callback?orderId=${finalOrderId}`;

    // Add cancel/failure redirect
    const cancelRedirect = 
      process.env.KASHIER_WEBHOOK_REDIRECT_URL_FAILD ||
      `${process.env.CLIENT_URL || "http://localhost:5173"}/payment/callback?orderId=${finalOrderId}&status=failed`;

    // Add webhook URL
    const webhookUrl = process.env.KASHIER_WEBHOOK_URL || process.env.KAHIER_WEBHOOK_URL;

    // Build final URL with encoded parameters
    if (merchantRedirect) {
      paymentUrl += `&merchantRedirect=${encodeURIComponent(merchantRedirect)}`;
    }
    if (cancelRedirect) {
      paymentUrl += `&failureRedirect=true&merchantRedirectError=${encodeURIComponent(cancelRedirect)}`;
    }
    if (webhookUrl) {
      // Auto-append path if not present
      let finalWebhookUrl = webhookUrl;
      if (!finalWebhookUrl.includes('/api/payment/webhook')) {
        finalWebhookUrl = finalWebhookUrl.replace(/\/$/, '') + '/api/payment/webhook';
      }
      paymentUrl += `&serverWebhook=${encodeURIComponent(finalWebhookUrl)}`;
    }

    console.log("🔐 Kashier Payment URL Generated:");
    console.log("  - Mode:", mode);
    console.log("  - Order ID:", finalOrderId);
    console.log("  - Amount:", formattedAmount, currency);
    console.log("  - Hash:", hash);
    console.log("  - Webhook URL:", webhookUrl);
    console.log("  - Full Payment URL:", paymentUrl);

    // Create payment record in database
    const payment = await Payment.create({
      orgId: orgId._id ? orgId._id : orgId,
      userId,
      planId,
      sessionId: `KASHIER-${finalOrderId}`,
      orderId: finalOrderId,
      amount: parseFloat(formattedAmount),
      currency: currency,
      status: "pending",
      metaData: {
        billingPeriod,
        planName: plan.name,
        paymentMethod: "kashier",
        merchantId: merchantId,
        hash: hash,
      },
    });

    // Return session URL to client
    res.status(201).json({
      success: true,
      message: "Payment session created successfully",
      data: {
        sessionId: `KASHIER-${finalOrderId}`,
        sessionUrl: paymentUrl,
        orderId: finalOrderId,
        amount: parseFloat(formattedAmount),
        currency: currency,
        expiresAt: expireAt,
        paymentId: payment._id,
        hash: hash,
        mode: mode,
      },
    });
  } catch (error) {
    const fs = require('fs');
    const path = require('path');
    const logPath = path.join(__dirname, '../server-error.log');
    const logEntry = {
      timestamp: new Date().toISOString(),
      message: error.message,
      response: error.response?.data,
      stack: error.stack
    };
    try {
      fs.appendFileSync(logPath, JSON.stringify(logEntry, null, 2) + '\n---\n');
    } catch (e) { console.error("Failed to write log", e); }

    console.error("Payment session error details:", logEntry);
    next(error);
  }
};

/**
 * Handle Kashier webhook notifications
 * POST /api/payment/webhook
 */
exports.handleWebhook = async (req, res, next) => {
  try {
    console.log("📥 Kashier Webhook received:", JSON.stringify(req.body, null, 2));

    const webhookData = req.body;
    
    // Kashier sends webhook in format: { event: "pay", data: { ... }, hash: "..." }
    // Extract the data object if it exists
    const data = webhookData.data || webhookData;
    
    // Parse fields from the correct location
    const orderId = data.merchantOrderId || data.orderId || webhookData.merchantOrderId || webhookData.orderId;
    const status = data.status || webhookData.paymentStatus || webhookData.status;
    const paymentMethod = data.method || webhookData.paymentMethod || webhookData.method || "card";
    const transactionId = data.transactionId || webhookData.transactionId;
    const kashierOrderId = data.kashierOrderId || webhookData.kashierOrderId;

    console.log("📋 Parsed webhook data:", { orderId, status, paymentMethod, transactionId, kashierOrderId });

    // Find the payment record
    let payment = await Payment.findOne({ 
      $or: [
        { orderId: orderId },
        { sessionId: `KASHIER-${orderId}` },
        { sessionId: `LEGACY-${orderId}` },
        { sessionId: webhookData.sessionId }
      ]
    }).populate('planId');

    if (!payment) {
      console.error("❌ Payment not found for webhook:", { orderId, sessionId: webhookData.sessionId });
      return res.status(200).json({ received: true, message: "Payment not found" });
    }

    console.log("📦 Found payment:", payment.orderId, "Current status:", payment.status);

    // Update payment status based on webhook data
    const previousStatus = payment.status;
    
    // Handle various success statuses from Kashier
    const successStatuses = ["SUCCESS", "CAPTURED", "success", "captured", "PAID", "paid"];
    const failedStatuses = ["FAILED", "DECLINED", "failed", "declined", "REJECTED", "rejected"];
    const expiredStatuses = ["EXPIRED", "expired", "CANCELLED", "cancelled"];

    if (successStatuses.includes(status)) {
      payment.status = "success";
      payment.paymentMethod = paymentMethod;
      payment.kashierResponse = webhookData;
      if (transactionId) {
        payment.transactionId = transactionId;
      }

      // Activate or update subscription
      await activateSubscription(payment);
      
      console.log(`✅ Payment successful: ${payment.orderId}`);
    } else if (failedStatuses.includes(status)) {
      payment.status = "failed";
      payment.failureReason = webhookData.failureReason || webhookData.message || webhookData.error || "Payment failed";
      payment.kashierResponse = webhookData;
      
      console.log(`❌ Payment failed: ${payment.orderId}`);
    } else if (expiredStatuses.includes(status)) {
      payment.status = "expired";
      payment.kashierResponse = webhookData;
      
      console.log(`⏰ Payment expired: ${payment.orderId}`);
    } else {
      console.log(`ℹ️ Unhandled status: ${status} for order: ${payment.orderId}`);
    }

    await payment.save();

    // Always respond with 200 to acknowledge webhook
    res.status(200).json({ 
      received: true, 
      message: "Webhook processed",
      previousStatus,
      newStatus: payment.status,
    });
  } catch (error) {
    console.error("Webhook processing error:", error);
    // Still return 200 to prevent retries for processing errors
    res.status(200).json({ received: true, error: error.message });
  }
};

/**
 * Activate subscription after successful payment
 */
const activateSubscription = async (payment) => {
  try {
    const { orgId, planId, metaData } = payment;
    const billingPeriod = metaData?.billingPeriod || "monthly";

    console.log(`🔄 Activating subscription for org: ${orgId}, plan: ${planId}`);

    // Calculate subscription dates
    const startDate = new Date();
    const endDate = new Date();
    
    if (billingPeriod === "yearly") {
      endDate.setFullYear(endDate.getFullYear() + 1);
    } else {
      endDate.setMonth(endDate.getMonth() + 1);
    }

    // Check if there's an existing subscription
    const existingSubscription = await Subscription.findOne({
      orgId,
      status: { $in: ["trialing", "active", "past_due"] },
    });

    if (existingSubscription) {
      // Update existing subscription
      existingSubscription.planId = planId;
      existingSubscription.status = "active";
      existingSubscription.startDate = startDate;
      existingSubscription.endDate = endDate;
      existingSubscription.renewalDate = endDate;
      existingSubscription.billingPeriod = billingPeriod;
      existingSubscription.trialEndsAt = null;
      await existingSubscription.save();
      
      console.log(`📝 Updated subscription for org: ${orgId}`);
    } else {
      // Create new subscription
      await Subscription.create({
        orgId,
        planId,
        status: "active",
        startDate,
        endDate,
        renewalDate: endDate,
        billingPeriod,
      });
      
      console.log(`🆕 Created new subscription for org: ${orgId}`);
    }

    // Also update the organization's currentPlanId
    await Organization.findByIdAndUpdate(orgId, {
      currentPlanId: planId,
    });
    
    console.log(`✅ Organization ${orgId} plan updated to ${planId}`);

  } catch (error) {
    console.error("Error activating subscription:", error);
    throw error;
  }
};

/**
 * Get payment session status
 * GET /api/payment/session/:sessionId
 */
exports.getPaymentSession = async (req, res, next) => {
  try {
    const { sessionId } = req.params;

    // Find payment in our database
    const payment = await Payment.findOne({ sessionId })
      .populate("planId", "name priceMonthly")
      .populate("orgId", "name");

    if (!payment) {
      const error = new Error("Payment session not found");
      error.statusCode = 404;
      throw error;
    }

    // Optionally fetch latest status from Kashier
    const isTestMode = process.env.KASHIER_MODE !== "live";
    const apiUrl = isTestMode 
      ? `https://test-api.kashier.io/v3/payment/sessions/${sessionId}/payment`
      : `https://api.kashier.io/v3/payment/sessions/${sessionId}/payment`;

    try {
      const response = await fetch(apiUrl, {
        method: "GET",
        headers: {
          "Authorization": process.env.KASHIER_SECRET_KEY,
        },
      });

      if (response.ok) {
        const kashierData = await response.json();
        
        // Update local status if different
        if (kashierData.data?.status && kashierData.data.status !== payment.status) {
          if (kashierData.data.status === "SUCCESS" || kashierData.data.status === "CAPTURED") {
            payment.status = "success";
          } else if (kashierData.data.status === "FAILED" || kashierData.data.status === "DECLINED") {
            payment.status = "failed";
          }
          await payment.save();
        }
      }
    } catch (fetchError) {
      console.error("Error fetching Kashier status:", fetchError);
      // Continue with local data
    }

    res.status(200).json({
      success: true,
      data: {
        sessionId: payment.sessionId,
        orderId: payment.orderId,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
        paymentMethod: payment.paymentMethod,
        plan: payment.planId,
        organization: payment.orgId,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get payment history for organization
 * GET /api/payment/history
 */
exports.getPaymentHistory = async (req, res, next) => {
  try {
    const orgId = req.user.orgId;
    const { page = 1, limit = 10, status } = req.query;

    const query = { orgId };
    if (status) {
      query.status = status;
    }

    const payments = await Payment.find(query)
      .populate("planId", "name priceMonthly")
      .populate("userId", "name email")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(parseInt(limit));

    const total = await Payment.countDocuments(query);

    res.status(200).json({
      success: true,
      data: {
        payments,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total,
          pages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Get available plans for payment
 * GET /api/payment/plans
 */
exports.getAvailablePlans = async (req, res, next) => {
  try {
    const plans = await Plan.find({ isActive: true }).select(
      "name code priceMonthly description limits features"
    );

    // Add yearly pricing with discount
    const plansWithYearly = plans.map((plan) => ({
      ...plan.toObject(),
      priceYearly: parseFloat((plan.priceMonthly * 12 * 0.8).toFixed(2)),
      yearlyDiscount: 20,
    }));

    res.status(200).json({
      success: true,
      data: plansWithYearly,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Verify payment callback (for client redirect)
 * GET /api/payment/verify/:orderId
 */
exports.verifyPayment = async (req, res, next) => {
  try {
    const { orderId } = req.params;

    const payment = await Payment.findOne({ orderId })
      .populate("planId", "name priceMonthly")
      .populate("orgId", "name");

    if (!payment) {
      const error = new Error("Payment not found");
      error.statusCode = 404;
      throw error;
    }

    res.status(200).json({
      success: true,
      data: {
        orderId: payment.orderId,
        status: payment.status,
        amount: payment.amount,
        currency: payment.currency,
        plan: payment.planId,
        organization: payment.orgId,
        createdAt: payment.createdAt,
      },
    });
  } catch (error) {
    next(error);
  }
};
