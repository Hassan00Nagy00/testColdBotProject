const jwt = require("jsonwebtoken");
const User = require("../Models/user");

async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Authorization header required" });
  }

  const token = authHeader.split(" ")[1];

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);

    // Handle impersonation tokens
    if (payload.isImpersonated === true) {
      // For impersonation, use the target user ID from payload
      const targetUser = await User.findById(payload.userId || payload.id)
        .select("-password")
        .populate({
          path: "orgId",
          populate: {
            path: "currentPlanId",
          },
        });

      if (!targetUser) {
        return res.status(401).json({ message: "Impersonated user not found" });
      }

      // Attach impersonation metadata
      req.user = targetUser;
      req.user.isImpersonated = true;
      req.user.impersonatedBy = payload.impersonatedBy;
      next();
      return;
    }

    // Normal authentication flow
    const user = await User.findById(payload.id)
      .select("-password")
      .populate({
        path: "orgId",
        populate: {
          path: "currentPlanId",
        },
      });
    if (!user) {
      return res.status(401).json({ message: "Invalid token payload" });
    }
    req.user = user;
    next();
  } catch (err) {
    console.error("Auth middleware error:", err.message);

    // Log to file
    const fs = require("fs");
    const path = require("path");
    const logPath = path.join(__dirname, "../server-error.log");
    const logEntry = {
      timestamp: new Date().toISOString(),
      type: "AUTH_ERROR",
      message: err.message,
      stack: err.stack,
    };
    try {
      fs.appendFileSync(logPath, JSON.stringify(logEntry, null, 2) + "\n---\n");
    } catch (e) {
      console.error("Failed to write log", e);
    }

    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

module.exports = authenticate;

const jwt = require("jsonwebtoken");

/**
 * If your project already has auth middleware, keep using it.
 * This one matches the README claims: token payload includes userId, orgId, role.
 */
function protect(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const [type, token] = header.split(" ");
    if (type !== "Bearer" || !token) {
      return res
        .status(401)
        .json({ status: "error", message: "Not authorized, missing token" });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET || "dev_secret");
    req.user = {
      id: decoded.userId || decoded.id,
      orgId: decoded.orgId,
      role: decoded.role,
    };

    if (!req.user.id || !req.user.orgId) {
      return res
        .status(401)
        .json({
          status: "error",
          message: "Invalid token payload (missing userId/orgId)",
        });
    }

    next();
  } catch (err) {
    return res
      .status(401)
      .json({ status: "error", message: "Not authorized, token failed" });
  }
}

module.exports = { protect };
