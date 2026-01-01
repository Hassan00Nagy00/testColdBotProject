const AuditLog = require("../Models/auditLog");
const crypto = require("crypto");

/**
 * Sanitize log values to prevent log injection attacks
 * Removes CR/LF characters and other potentially dangerous characters
 */
function sanitizeLogValue(value) {
  if (typeof value === "string") {
    return value.replace(/[\r\n\t]/g, "").substring(0, 1000); // Limit length
  }
  if (typeof value === "object" && value !== null) {
    const sanitized = {};
    for (const [key, val] of Object.entries(value)) {
      // Never log sensitive fields
      if (
        ["password", "token", "secret", "apiKey", "apikey"].includes(
          key.toLowerCase()
        )
      ) {
        sanitized[key] = "[REDACTED]";
      } else {
        sanitized[key] = sanitizeLogValue(val);
      }
    }
    return sanitized;
  }
  return value;
}

/**
 * Generate or retrieve request ID from request
 */
function getRequestId(req) {
  if (!req.requestId) {
    req.requestId = crypto.randomUUID();
  }
  return req.requestId;
}

/**
 * Get client IP address
 */
function getClientIp(req) {
  return (
    req.ip ||
    req.connection?.remoteAddress ||
    req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
    req.headers["x-real-ip"] ||
    "unknown"
  );
}

/**
 * Audit log helper function
 * @param {Object} req - Express request object
 * @param {string} action - Action name (e.g., "ADMIN_SET_GLOBAL_ROLE")
 * @param {string} targetType - Target type (e.g., "User", "Organization")
 * @param {string|ObjectId} targetId - Target ID
 * @param {Object} metadata - Additional metadata (will be sanitized)
 * @param {string} result - "success" or "fail"
 */
async function auditLog(
  req,
  action,
  targetType,
  targetId,
  metadata = {},
  result = "success"
) {
  try {
    const actorUserId = req.user?._id || req.user?.id;
    const actorOrgId = req.user?.orgId?._id || req.user?.orgId || null;

    // Sanitize metadata to prevent log injection and remove sensitive data
    const sanitizedMetadata = sanitizeLogValue(metadata);

    await AuditLog.create({
      actorUserId,
      actorOrgId,
      action,
      targetType,
      targetId,
      requestId: getRequestId(req),
      ip: getClientIp(req),
      userAgent: req.headers["user-agent"] || "unknown",
      metadata: sanitizedMetadata,
      result,
    });
  } catch (error) {
    // Don't throw errors from audit logging - log to console instead
    console.error("Audit log error:", error.message);
  }
}

/**
 * Middleware to attach request ID and audit helper to request
 */
function attachAuditHelpers(req, res, next) {
  getRequestId(req); // Ensure requestId exists
  req.auditLog = (action, targetType, targetId, metadata, result) =>
    auditLog(req, action, targetType, targetId, metadata, result);
  next();
}

module.exports = {
  auditLog,
  attachAuditHelpers,
  sanitizeLogValue,
};
