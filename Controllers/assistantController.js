const Assistant = require('../Models/assistant');
const User = require('../Models/user');
const { createVapiAssistant, updateVapiAssistant, deleteVapiAssistant } = require('../utils/vapiService');

// Default model that Vapi supports
const DEFAULT_VAPI_MODEL = process.env.VAPI_DEFAULT_MODEL;

// Helper function to map local data to VAPI structure
const mapToVapiCreate = (data) => {
    // Basic mapping, can be expanded
    const payload = {
        name: data.name,
        model: {
            provider: 'openai',
            model: data.model || DEFAULT_VAPI_MODEL,
            messages: [
                { role: 'system', content: data.systemPrompt || 'You are a helpful assistant.' }
            ]
        },
        firstMessage: data.firstMessage || 'Hello! How can I help you today?',
    };
    
    // Only add voice if provided
    if (data.voice && data.voice.voiceId) {
        payload.voice = data.voice;
    }
    
    // Only add tools if provided and not empty
    if (data.tools && data.tools.length > 0) {
        payload.model.tools = data.tools;
    }
    
    return payload;
};


// @desc    Create a new assistant
// @route   POST /api/assistants
// @access  Private
async function createAssistant(req, res, next) {
    try {
        const userId = req.user.id;
        const user = await User.findById(userId);

        if (!user || !user.orgId) {
            const err = new Error("Organization not found for the user.");
            err.statusCode = 404;
            return next(err);
        }

        let vapiId = null;
        
        // Try to create on VAPI (optional - will still work without VAPI)
        if (process.env.VAPI_API_KEY) {
            try {
                const vapiPayload = mapToVapiCreate(req.body);
                const vapiAssistant = await createVapiAssistant(vapiPayload);
                vapiId = vapiAssistant.id;
            } catch (vapiError) {
                console.warn('VAPI creation failed, creating locally only:', vapiError.message);
            }
        }

        // Create assistant in local DB
        const localAssistantData = {
            ...req.body,
            vapiId,
            orgId: user.orgId
        };
        
        const assistant = await Assistant.create(localAssistantData);

        res.status(201).json({
            success: true,
            data: assistant
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Get all assistants for an organization
// @route   GET /api/assistants
// @access  Private
async function getAssistants(req, res, next) {
    try {
        const userId = req.user.id;
        const user = await User.findById(userId);

        if (!user || !user.orgId) {
            const err = new Error("Organization not found for the user.");
            err.statusCode = 404;
            return next(err);
        }

        const assistants = await Assistant.find({ orgId: user.orgId });

        res.status(200).json({
            success: true,
            count: assistants.length,
            data: assistants
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Get a single assistant by ID
// @route   GET /api/assistants/:id
// @access  Private
async function getAssistantById(req, res, next) {
    try {
        const userId = req.user.id;
        const user = await User.findById(userId);
        const assistantId = req.params.id;

        if (!user || !user.orgId) {
            const err = new Error("Organization not found for the user.");
            err.statusCode = 404;
            return next(err);
        }

        const assistant = await Assistant.findOne({ _id: assistantId, orgId: user.orgId });

        if (!assistant) {
            const err = new Error("Assistant not found.");
            err.statusCode = 404;
            return next(err);
        }

        res.status(200).json({
            success: true,
            data: assistant
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Update an assistant
// @route   PUT /api/assistants/:id
// @access  Private
async function updateAssistant(req, res, next) {
    try {
        const userId = req.user.id;
        const user = await User.findById(userId);
        const assistantId = req.params.id;
        const body = req.body;

        if (!user || !user.orgId) {
            const err = new Error("Organization not found for the user.");
            err.statusCode = 404;
            return next(err);
        }

        let assistant = await Assistant.findOne({ _id: assistantId, orgId: user.orgId });

        if (!assistant) {
            const err = new Error("Assistant not found.");
            err.statusCode = 404;
            return next(err);
        }
        
        // Update VAPI assistant if synced (optional)
        if (assistant.vapiId && process.env.VAPI_API_KEY) {
            try {
                const vapiUpdatePayload = {};
                if (body.name) vapiUpdatePayload.name = body.name;
                if (body.model || body.systemPrompt || body.tools) {
                    vapiUpdatePayload.model = {
                        provider: 'openai',
                        model: body.model ?? assistant.model,
                        messages: [{ role: 'system', content: body.systemPrompt ?? assistant.systemPrompt }],
                        tools: body.tools ?? assistant.tools
                    }
                }
                if (body.voice) vapiUpdatePayload.voice = body.voice;
                if (body.firstMessage) vapiUpdatePayload.firstMessage = body.firstMessage;
                
                await updateVapiAssistant(assistant.vapiId, vapiUpdatePayload);
            } catch (vapiError) {
                console.warn('VAPI update failed, updating locally only:', vapiError.message);
            }
        }

        // Update local assistant
        Object.assign(assistant, body);
        assistant = await assistant.save();

        res.status(200).json({
            success: true,
            data: assistant
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Delete an assistant
// @route   DELETE /api/assistants/:id
// @access  Private
async function deleteAssistant(req, res, next) {
    try {
        const userId = req.user.id;
        const user = await User.findById(userId);
        const assistantId = req.params.id;

        if (!user || !user.orgId) {
            const err = new Error("Organization not found for the user.");
            err.statusCode = 404;
            return next(err);
        }

        const assistant = await Assistant.findOne({ _id: assistantId, orgId: user.orgId });

        if (!assistant) {
            const err = new Error("Assistant not found.");
            err.statusCode = 404;
            return next(err);
        }

        // Delete from VAPI if synced (optional)
        if (assistant.vapiId && process.env.VAPI_API_KEY) {
            try {
                await deleteVapiAssistant(assistant.vapiId);
            } catch (vapiError) {
                console.warn('VAPI deletion failed:', vapiError.message);
            }
        }

        // Delete from local DB
        await Assistant.findByIdAndDelete(assistantId);

        res.status(200).json({
            success: true,
            data: {}
        });
    } catch (err) {
        next(err);
    }
}


module.exports = {
    createAssistant,
    getAssistants,
    getAssistantById,
    updateAssistant,
    deleteAssistant
};
