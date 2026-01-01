const mongoose = require('mongoose');

const phoneNumberSchema = new mongoose.Schema({
  orgId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: [true, 'Organization ID is required']
  },
  agentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Agent',
    required: [true, 'Agent ID is required']
  },
  provider: {
    type: String,
    enum: ['vapi', 'twilio', 'vonage', 'telnyx'],
    required: [true, 'Provider is required']
  },
  phoneNumber: {
    type: String,
    required: [true, 'Phone number is required'],
    trim: true
  },
  country: {
    type: String,
    required: [true, 'Country is required'],
    trim: true
  },
  isVerified: {
    type: Boolean,
    default: false
  },
  isDefaultForAgent: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true // This will automatically add createdAt and updatedAt fields
});

// Add a compound index to ensure only one default number per agent
phoneNumberSchema.index(
  { agentId: 1, isDefaultForAgent: 1 },
  { 
    unique: true,
    partialFilterExpression: { isDefaultForAgent: true }
  }
);

// Add index for phone number lookups
phoneNumberSchema.index({ phoneNumber: 1 }, { unique: true });

module.exports = mongoose.model('PhoneNumber', phoneNumberSchema);