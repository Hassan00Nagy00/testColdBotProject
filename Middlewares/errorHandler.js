/**
 * Map of technical error patterns to user-friendly messages
 */
const userFriendlyMessages = {
  // MongoDB duplicate key errors
  'E11000': 'This record already exists. Please use different information.',
  'duplicate key error': 'This record already exists. Please use different information.',
  
  // JWT errors
  'jwt expired': 'Your session has expired. Please log in again.',
  'jwt malformed': 'Your session is invalid. Please log in again.',
  'invalid token': 'Your session is invalid. Please log in again.',
  'invalid signature': 'Your session is invalid. Please log in again.',
  'No auth token': 'Please log in to continue.',
  
  // Mongoose validation errors
  'ValidationError': 'Please check your input and try again.',
  'CastError': 'Invalid data format. Please check your input.',
  
  // Network/connection errors
  'ECONNREFUSED': 'Unable to connect to the server. Please try again later.',
  'ETIMEDOUT': 'The request timed out. Please try again.',
  
  // Generic server errors
  'Internal Server Error': 'Something went wrong. Please try again later.',
};

/**
 * Get a user-friendly error message
 */
function getUserFriendlyMessage(err) {
  const originalMessage = err.message || '';
  
  // Check for known error patterns
  for (const [pattern, friendlyMessage] of Object.entries(userFriendlyMessages)) {
    if (originalMessage.toLowerCase().includes(pattern.toLowerCase())) {
      return friendlyMessage;
    }
  }
  
  // Handle Mongoose ValidationError specifically
  if (err.name === 'ValidationError' && err.errors) {
    const messages = Object.values(err.errors).map(e => {
      // Convert technical validation messages to user-friendly ones
      const msg = e.message || '';
      if (msg.includes('is required')) {
        const field = e.path.charAt(0).toUpperCase() + e.path.slice(1);
        return `${field} is required.`;
      }
      if (msg.includes('is not a valid enum value')) {
        const field = e.path.charAt(0).toUpperCase() + e.path.slice(1);
        return `Invalid value for ${field}.`;
      }
      return msg;
    });
    return messages.join(' ');
  }
  
  // Handle MongoDB duplicate key error
  if (err.code === 11000 || err.message?.includes('E11000')) {
    const field = err.keyValue ? Object.keys(err.keyValue)[0] : 'record';
    const fieldName = field.charAt(0).toUpperCase() + field.slice(1);
    return `This ${fieldName.toLowerCase()} is already in use. Please try a different one.`;
  }
  
  // Handle Mongoose CastError (invalid ObjectId, etc.)
  if (err.name === 'CastError') {
    return 'Invalid data format. Please check your input and try again.';
  }
  
  // If it's already a user-friendly message (has statusCode set by us), return as-is
  if (err.statusCode && err.statusCode < 500) {
    return originalMessage;
  }
  
  // For 500 errors, hide technical details from users
  if (!err.statusCode || err.statusCode >= 500) {
    return 'Something went wrong on our end. Please try again later.';
  }
  
  return originalMessage;
}

function errorHandler(err, req, res, next) {
  // Log the full error for debugging (server-side only)
  console.error('Error:', {
    message: err.message,
    stack: err.stack,
    code: err.code,
    name: err.name
  });
  
  const status = err.statusCode || 500;
  const userMessage = getUserFriendlyMessage(err);
  
  const payload = {
    status,
    message: userMessage,
  };
  
  // Include validation details if available (already user-friendly)
  if (err.details && Array.isArray(err.details)) {
    payload.details = err.details;
  }
  
  res.status(status).json(payload);
}

module.exports = errorHandler;
