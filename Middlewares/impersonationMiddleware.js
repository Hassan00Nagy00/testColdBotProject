/**
 * Middleware to block sensitive actions during impersonation
 * Should be used on routes that should not be accessible while impersonating
 */
function blockImpersonatedSensitiveActions(req, res, next) {
  // Check if request is from an impersonated session
  if (req.user?.isImpersonated === true) {
    return res.status(403).json({
      message: "This action is not allowed while impersonating",
      code: "IMPERSONATION_BLOCKED",
    });
  }
  next();
}

module.exports = {
  blockImpersonatedSensitiveActions,
};
