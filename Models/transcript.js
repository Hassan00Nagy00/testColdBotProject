const mongoose = require('mongoose');

const transcriptSchema = new mongoose.Schema({
  orgId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Organization',
    required: [true, 'Organization ID is required']
  },
  callId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Call',
    required: [true, 'Call ID is required']
  },
  agentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Agent',
    required: [true, 'Agent ID is required']
  },
  fullText: {
    type: String,
    required: [true, 'Transcript text is required']
  },
  summary: {
    type: String
  },
  sentiment: {
    type: String,
    enum: ['positive', 'neutral', 'negative']
  },
  language: {
    type: String,
    default: 'en-US',
    trim: true
  }
}, {
  timestamps: { 
    createdAt: 'createdAt',
    updatedAt: false // We don't need updatedAt for transcripts
  }
});

// Add indexes for frequently queried fields
transcriptSchema.index({ callId: 1 }, { unique: true });
transcriptSchema.index({ agentId: 1, createdAt: -1 });
transcriptSchema.index({ orgId: 1, createdAt: -1 });

// Text index for full-text search
transcriptSchema.index({ fullText: 'text', summary: 'text' });

module.exports = mongoose.model('Transcript', transcriptSchema);