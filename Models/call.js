const mongoose = require('mongoose');

const callSchema = new mongoose.Schema({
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
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'User ID is required']
  },
  vapiCallId: {
    type: String,
    trim: true
  },
  direction: {
    type: String,
    enum: ['outbound', 'inbound'],
    required: [true, 'Call direction is required']
  },
  from: {
    type: String,
    required: [true, 'Caller number is required'],
    trim: true
  },
  to: {
    type: String,
    required: [true, 'Recipient number is required'],
    trim: true
  },
  status: {
    type: String,
    enum: ['queued', 'ringing', 'in_progress', 'completed', 'failed'],
    default: 'queued'
  },
  startTime: {
    type: Date
  },
  endTime: {
    type: Date
  },
  durationSeconds: {
    type: Number,
    min: 0
  },
  recordingUrl: {
    type: String,
    trim: true
  },
  outcome: {
    type: String,
    enum: ['no_answer', 'answered', 'qualified', 'booked_meeting']
  },
  tags: [{
    type: String,
    trim: true
  }],
  metadata: {
    campaign: {
      type: String,
      trim: true
    },
    leadId: {
      type: String,
      trim: true
    }
  }
}, {
  timestamps: true // This will automatically add createdAt and updatedAt fields
});

// Add indexes for frequently queried fields
callSchema.index({ orgId: 1, status: 1 });
callSchema.index({ agentId: 1, startTime: -1 });
callSchema.index({ userId: 1, startTime: -1 });
callSchema.index({ from: 1, to: 1 });
callSchema.index({ vapiCallId: 1 }, { unique: true, sparse: true });

// Virtual for call duration in minutes
callSchema.virtual('durationMinutes').get(function() {
  return this.durationSeconds ? Math.ceil(this.durationSeconds / 60) : 0;
});

module.exports = mongoose.model('Call', callSchema);