/**
 * Simple in-memory rate limiter
 * For production, consider using redis-based rate limiting (e.g., express-rate-limit with redis store)
 */

const rateLimitStore = new Map();

/**
 * Rate limiter middleware
 * @param {Object} options - Rate limit options
 * @param {number} options.windowMs - Time window in milliseconds
 * @param {number} options.max - Maximum number of requests per window
 * @param {string} options.keyGenerator - Function to generate key (default: uses IP)
 */
function rateLimiter(options = {}) {
  const {
    windowMs = 15 * 60 * 1000, // 15 minutes
    max = 100, // 100 requests per window
    keyGenerator = (req) => {
      return (
        req.ip ||
        req.connection?.remoteAddress ||
        req.headers["x-forwarded-for"]?.split(",")[0]?.trim() ||
        "unknown"
      );
    },
  } = options;

  return (req, res, next) => {
    const key = keyGenerator(req);
    const now = Date.now();

    // Clean up old entries periodically (simple cleanup)
    if (Math.random() < 0.01) {
      // 1% chance to clean up
      for (const [k, v] of rateLimitStore.entries()) {
        if (now - v.resetTime > windowMs) {
          rateLimitStore.delete(k);
        }
      }
    }

    const record = rateLimitStore.get(key);

    if (!record || now - record.resetTime > windowMs) {
      // New window
      rateLimitStore.set(key, {
        count: 1,
        resetTime: now,
      });
      return next();
    }

    if (record.count >= max) {
      return res.status(429).json({
        message: "Too many requests, please try again later",
        retryAfter: Math.ceil((record.resetTime + windowMs - now) / 1000),
      });
    }

    record.count++;
    next();
  };
}

/**
 * Strict rate limiter for sensitive endpoints (admin actions, auth)
 */
const strictRateLimiter = rateLimiter({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // 10 requests per 15 minutes
});

/**
 * Admin rate limiter
 */
const adminRateLimiter = rateLimiter({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 100, // 100 requests per hour
});

module.exports = {
  rateLimiter,
  strictRateLimiter,
  adminRateLimiter,
};

