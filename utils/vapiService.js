const axios = require('axios');

// Create axios instance with dynamic authorization
// Note: We get the API key on each request to ensure it's loaded from env
const getVapiClient = () => {
    const apiKey = process.env.VAPI_API_KEY;
    if (!apiKey) {
        console.warn('VAPI_API_KEY not configured in environment');
        return null;
    }
    return axios.create({
        baseURL: 'https://api.vapi.ai',
        headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json'
        }
    });
};

/**
 * Creates an assistant on the VAPI platform.
 * @param {object} assistantData - The data for the new assistant.
 * @returns {Promise<object>} The created assistant data from VAPI.
 */
const createVapiAssistant = async (assistantData) => {
    const vapi = getVapiClient();
    if (!vapi) {
        throw new Error('VAPI_API_KEY not configured');
    }
    
    try {
        console.log('Creating VAPI assistant with payload:', JSON.stringify(assistantData, null, 2));
        const response = await vapi.post('/assistant', assistantData);
        console.log('VAPI assistant created successfully:', response.data.id);
        return response.data;
    } catch (error) {
        const errorDetails = error.response ? error.response.data : error.message;
        console.error('Error creating VAPI assistant:', errorDetails);
        throw new Error(`Failed to create assistant on VAPI platform: ${JSON.stringify(errorDetails)}`);
    }
};

/**
 * Updates an assistant on the VAPI platform.
 * @param {string} vapiId - The ID of the VAPI assistant to update.
 * @param {object} assistantData - The new data for the assistant.
 * @returns {Promise<object>} The updated assistant data from VAPI.
 */
const updateVapiAssistant = async (vapiId, assistantData) => {
    const vapi = getVapiClient();
    if (!vapi) {
        throw new Error('VAPI_API_KEY not configured');
    }
    
    try {
        console.log('Updating VAPI assistant:', vapiId, 'with payload:', JSON.stringify(assistantData, null, 2));
        const response = await vapi.patch(`/assistant/${vapiId}`, assistantData);
        console.log('VAPI assistant updated successfully:', vapiId);
        return response.data;
    } catch (error) {
        const errorDetails = error.response ? error.response.data : error.message;
        console.error('Error updating VAPI assistant:', errorDetails);
        throw new Error(`Failed to update assistant on VAPI platform: ${JSON.stringify(errorDetails)}`);
    }
};

/**
 * Deletes an assistant from the VAPI platform.
 * @param {string} vapiId - The ID of the VAPI assistant to delete.
 * @returns {Promise<void>}
 */
const deleteVapiAssistant = async (vapiId) => {
    const vapi = getVapiClient();
    if (!vapi) {
        throw new Error('VAPI_API_KEY not configured');
    }
    
    try {
        console.log('Deleting VAPI assistant:', vapiId);
        await vapi.delete(`/assistant/${vapiId}`);
        console.log('VAPI assistant deleted successfully:', vapiId);
    } catch (error) {
        const errorDetails = error.response ? error.response.data : error.message;
        console.error('Error deleting VAPI assistant:', errorDetails);
        throw new Error(`Failed to delete assistant from VAPI platform: ${JSON.stringify(errorDetails)}`);
    }
};

/**
 * Gets all calls from the VAPI platform with optional filtering.
 * @param {object} options - Filter options
 * @param {string} [options.assistantId] - Filter by assistant ID
 * @param {number} [options.limit] - Maximum number of calls to return (default 100)
 * @returns {Promise<Array>} Array of call objects
 */
const getVapiCalls = async (options = {}) => {
    const vapi = getVapiClient();
    if (!vapi) {
        throw new Error('VAPI_API_KEY not configured');
    }
    
    try {
        const params = new URLSearchParams();
        if (options.assistantId) params.append('assistantId', options.assistantId);
        if (options.limit) params.append('limit', options.limit.toString());
        
        const queryString = params.toString();
        const url = queryString ? `/call?${queryString}` : '/call';
        
        console.log('Fetching VAPI calls with URL:', url);
        const response = await vapi.get(url);
        console.log('VAPI calls fetched successfully, count:', response.data?.length || 0);
        return response.data || [];
    } catch (error) {
        const errorDetails = error.response ? error.response.data : error.message;
        console.error('Error fetching VAPI calls:', errorDetails);
        throw new Error(`Failed to fetch calls from VAPI platform: ${JSON.stringify(errorDetails)}`);
    }
};

/**
 * Gets a single call by ID from the VAPI platform.
 * @param {string} callId - The ID of the call to fetch
 * @returns {Promise<object>} The call object with details (transcript, recording, cost, etc.)
 */
const getVapiCallById = async (callId) => {
    const vapi = getVapiClient();
    if (!vapi) {
        throw new Error('VAPI_API_KEY not configured');
    }
    
    try {
        console.log('Fetching VAPI call:', callId);
        const response = await vapi.get(`/call/${callId}`);
        console.log('VAPI call fetched successfully:', callId);
        return response.data;
    } catch (error) {
        const errorDetails = error.response ? error.response.data : error.message;
        console.error('Error fetching VAPI call:', errorDetails);
        throw new Error(`Failed to fetch call from VAPI platform: ${JSON.stringify(errorDetails)}`);
    }
};

module.exports = {
    createVapiAssistant,
    updateVapiAssistant,
    deleteVapiAssistant,
    getVapiCalls,
    getVapiCallById
};
