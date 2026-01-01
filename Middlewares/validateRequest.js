function validate(schema, source = "body") {
  return (req, res, next) => {
    const dataToValidate = source === "query" ? req.query : req.body;
    const { error, value } = schema.validate(dataToValidate, {
      abortEarly: false,
      stripUnknown: true,
    });
    
    if (error) {
      const validationError = new Error("Validation failed");
      validationError.statusCode = 400;
      validationError.details = error.details.map((detail) => detail.message);
      return next(validationError);
    }
    
    // Replace the source with validated and sanitized values
    if (source === "query") {
      req.query = value;
    } else {
      req.body = value;
    }
    
    next();
  };
}

module.exports = validate;
