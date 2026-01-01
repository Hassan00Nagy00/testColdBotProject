const express = require('express');
const router = express.Router();
const { getCalls, getCallById } = require('../Controllers/callLogController');
const authMiddleware = require('../Middlewares/authMiddleware');

// All routes require authentication
router.use(authMiddleware);

router.route('/')
    .get(getCalls);

router.route('/:id')
    .get(getCallById);

module.exports = router;
