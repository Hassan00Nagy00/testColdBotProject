const mongoose = require('mongoose');

const agentSchema = new mongoose.Schema({
  orgId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: [true, 'Organization ID is required']
  },
  name: {
    type: String,
    required: [true, 'Name is required'],
    trim: true
  },
  description: {
    type: String,
    trim: true
  },
  industry: {
    type: String,
    enum: ['real_estate', 'clinic', 'restaurant'],
    required: [true, 'Industry is required']
  },
  status: {
    type: String,
    enum: ['active', 'paused'],
    default: 'active'
  },
  language: {
    type: String,
    default: 'en-US',
    trim: true
  },
  voice: {
    type: String,
    trim: true
  },
  llmModel: {
    type: String,
    trim: true
  },
  promptConfig: {
    systemPrompt: {
      type: String,
      default: ''
    },
    instructions: {
      type: String,
      default: ''
    }
  },
  vapiAssistantId: {
    type: String,
    trim: true
  },
  vapiWorkflowId: {
    type: String,
    trim: true
  },
  defaultCallerId: {
    type: String,
    trim: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Created by user ID is required']
  }
}, {
  timestamps: true // This will automatically add createdAt and updatedAt fields
});

// Add indexes for frequently queried fields
agentSchema.index({ orgId: 1, status: 1 });
agentSchema.index({ vapiAssistantId: 1 });
agentSchema.index({ vapiWorkflowId: 1 });

module.exports = mongoose.model('Agent', agentSchema);