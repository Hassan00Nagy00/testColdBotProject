const mongoose = require('mongoose');

const apiKeySchema = new mongoose.Schema({
  orgId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: [true, 'Organization ID is required']
  },
  type: {
    type: String,
    enum: ['vapi', 'openai', 'stt', 'tts'],
    required: [true, 'API key type is required']
  },
  label: {
    type: String,
    required: [true, 'Label is required'],
    trim: true
  },
  hashedKey: {
    type: String,
    required: [true, 'Hashed key is required'],
    select: false
  },
  maskedKey: {
    type: String,
    required: [true, 'Masked key is required']
  },
  lastUsedAt: {
    type: Date
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Add indexes for frequently queried fields
apiKeySchema.index({ orgId: 1, type: 1, isActive: 1 });
apiKeySchema.index({ hashedKey: 1 }, { unique: true, sparse: true });

// Add a method to mask the key (static method)
apiKeySchema.statics.maskKey = function(key) {
  if (!key || key.length < 8) return key;
  return key.slice(0, 4) + '...' + key.slice(-4);
};

module.exports = mongoose.model('ApiKey', apiKeySchema);