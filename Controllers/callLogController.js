const { getVapiCalls, getVapiCallById } = require('../utils/vapiService');
const User = require('../Models/user');
const Assistant = require('../Models/assistant');

// @desc    Get all calls for the organization
// @route   GET /api/calls
// @access  Private
async function getCalls(req, res, next) {
    try {
        const userId = req.user.id;
        const user = await User.findById(userId);

        if (!user || !user.orgId) {
            const err = new Error("Organization not found for the user.");
            err.statusCode = 404;
            return next(err);
        }

        // Get optional query params
        const { assistantId, limit } = req.query;
        
        // If assistantId is provided, validate it belongs to this org
        if (assistantId) {
            const assistant = await Assistant.findOne({ vapiId: assistantId, orgId: user.orgId });
            if (!assistant) {
                // Try by local _id
                const localAssistant = await Assistant.findOne({ _id: assistantId, orgId: user.orgId });
                if (!localAssistant) {
                    const err = new Error("Assistant not found or doesn't belong to your organization.");
                    err.statusCode = 404;
                    return next(err);
                }
                // Use the vapiId if available
                if (localAssistant.vapiId) {
                    req.query.assistantId = localAssistant.vapiId;
                }
            }
        }

        // Get all assistants for this org to filter calls
        const orgAssistants = await Assistant.find({ orgId: user.orgId });
        const orgVapiIds = orgAssistants.map(a => a.vapiId).filter(Boolean);

        // If org has no assistants, return empty array immediately
        // This prevents data leakage from showing all VAPI calls
        if (orgVapiIds.length === 0) {
            return res.status(200).json({
                success: true,
                count: 0,
                data: []
            });
        }

        // Fetch calls from VAPI
        const options = {};
        if (req.query.assistantId) options.assistantId = req.query.assistantId;
        if (limit) options.limit = parseInt(limit, 10);

        let calls = await getVapiCalls(options);

        // Always filter calls to only show those belonging to org's assistants
        // This ensures data isolation between organizations
        calls = calls.filter(call => orgVapiIds.includes(call.assistantId));

        // Enrich calls with local assistant names
        const assistantMap = new Map(orgAssistants.map(a => [a.vapiId, a]));
        calls = calls.map(call => ({
            ...call,
            assistantName: assistantMap.get(call.assistantId)?.name || 'Unknown Assistant',
            localAssistantId: assistantMap.get(call.assistantId)?._id || null
        }));

        res.status(200).json({
            success: true,
            count: calls.length,
            data: calls
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Get a single call by ID
// @route   GET /api/calls/:id
// @access  Private
async function getCallById(req, res, next) {
    try {
        const userId = req.user.id;
        const user = await User.findById(userId);
        const callId = req.params.id;

        if (!user || !user.orgId) {
            const err = new Error("Organization not found for the user.");
            err.statusCode = 404;
            return next(err);
        }

        // Fetch call details from VAPI
        const call = await getVapiCallById(callId);

        // Verify this call belongs to an assistant in user's org
        const orgAssistants = await Assistant.find({ orgId: user.orgId });
        const orgVapiIds = orgAssistants.map(a => a.vapiId).filter(Boolean);

        if (!orgVapiIds.includes(call.assistantId)) {
            const err = new Error("Call not found or doesn't belong to your organization.");
            err.statusCode = 404;
            return next(err);
        }

        // Enrich with assistant name
        const assistant = orgAssistants.find(a => a.vapiId === call.assistantId);
        call.assistantName = assistant?.name || 'Unknown Assistant';
        call.localAssistantId = assistant?._id || null;

        res.status(200).json({
            success: true,
            data: call
        });
    } catch (err) {
        next(err);
    }
}

module.exports = {
    getCalls,
    getCallById
};
