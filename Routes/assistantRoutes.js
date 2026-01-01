const express = require('express');
const router = express.Router();
const {
    createAssistant,
    getAssistants,
    getAssistantById,
    updateAssistant,
    deleteAssistant
} = require('../Controllers/assistantController');
const authMiddleware = require('../Middlewares/authMiddleware');

// All routes require authentication
router.use(authMiddleware);

router.route('/')
    .post(createAssistant)
    .get(getAssistants);

router.route('/:id')
    .get(getAssistantById)
    .put(updateAssistant)
    .delete(deleteAssistant);

module.exports = router;
