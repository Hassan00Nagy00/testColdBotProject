const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
    role: {
        type: String,
        enum: ['user', 'agent', 'system'],
        required: true
    },
    content: {
        type: String,
        required: true
    }
}, { _id: false });

const toolSchema = new mongoose.Schema({
    type: {
        type: String,
        required: true,
        enum: ['function', 'api', 'webhook'] // Example tool types
    },
    name: {
        type: String,
        required: true
    },
    description: String,
    config: {
        type: mongoose.Schema.Types.Mixed 
    }
}, { _id: false });


const assistantSchema = new mongoose.Schema({
    vapiId: {
        type: String,
    },
    name: {
        type: String,
        required: [true, 'Assistant name is required'],
    },
    orgId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Organization',
        required: [true, 'Organization ID is required']
    },
    model: {
        type: String,
        default: 'chatgpt-4o-latest',
        required: true,
    },
    systemPrompt: {
        type: String,
        required: [true, 'System prompt is required']
    },
    voice: {
        provider: { type: String, default: '11labs' },
        voiceId: { type: String, default: 'default-voice' }
    },
    firstMessage: {
        type: String,
        required: [true, 'First message is required']
    },
    tools: [toolSchema],
    initialState: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    },
    history: [messageSchema],
    files: [{
        type: String,
    }],
    tokens: {
        type: Number,
        default: 0
    },
    temperature: {
        type: Number,
        default: 0.7,
        min: 0,
        max: 2
    },
    maxTokens: {
        type: Number,
        default: 2048,
        min: 50,
        max: 4096
    },
}, { timestamps: true });

module.exports = mongoose.model('Assistant', assistantSchema);