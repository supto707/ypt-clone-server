const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const StudySession = require('../models/StudySession');
const { protect } = require('../middleware/auth');

// @route   GET /api/sessions
// @desc    Get all study sessions for logged-in user
// @access  Private
router.get('/', protect, async (req, res) => {
    try {
        const { startDate, endDate, subjectId, isActive } = req.query;
        const filter = { userId: req.user._id };

        if (isActive !== undefined) {
            filter.isActive = isActive === 'true';
        }

        if (subjectId) {
            filter.subjectId = subjectId;
        }

        if (startDate || endDate) {
            filter.startTime = {};
            if (startDate) {
                filter.startTime.$gte = new Date(startDate);
            }
            if (endDate) {
                filter.startTime.$lte = new Date(endDate);
            }
        }

        const sessions = await StudySession.find(filter)
            .populate('subjectId', 'title color')
            .sort({ startTime: -1 })
            .limit(100);

        res.json(sessions);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   POST /api/sessions/start
// @desc    Start a new study session
// @access  Private
router.post('/start', [
    protect,
    body('subjectId').notEmpty().withMessage('Subject is required'),
    body('focusMode').optional().isBoolean()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        // Check if user already has an active session
        const activeSession = await StudySession.findOne({
            userId: req.user._id,
            isActive: true
        });

        if (activeSession) {
            return res.status(400).json({ message: 'You already have an active session. Please stop it first.' });
        }

        const { subjectId, focusMode } = req.body;

        const session = await StudySession.create({
            userId: req.user._id,
            subjectId,
            startTime: new Date(),
            focusMode: focusMode || false,
            isActive: true
        });

        const populatedSession = await StudySession.findById(session._id)
            .populate('subjectId', 'title color');

        res.status(201).json(populatedSession);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   POST /api/sessions/stop
// @desc    Stop the active study session
// @access  Private
router.post('/stop', [
    protect,
    body('sessionId').notEmpty().withMessage('Session ID is required')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { sessionId, allowedAppsTime } = req.body;

        const session = await StudySession.findOne({
            _id: sessionId,
            userId: req.user._id,
            isActive: true
        });

        if (!session) {
            return res.status(404).json({ message: 'Active session not found' });
        }

        session.endTime = new Date();
        session.allowedAppsTime = allowedAppsTime || 0;

        const updatedSession = await session.save();
        const populatedSession = await StudySession.findById(updatedSession._id)
            .populate('subjectId', 'title color');

        res.json(populatedSession);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   GET /api/sessions/:id
// @desc    Get single session
// @access  Private
router.get('/:id', protect, async (req, res) => {
    try {
        const session = await StudySession.findOne({
            _id: req.params.id,
            userId: req.user._id
        }).populate('subjectId', 'title color');

        if (!session) {
            return res.status(404).json({ message: 'Session not found' });
        }

        res.json(session);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   PUT /api/sessions/:id
// @desc    Edit a study session
// @access  Private
router.put('/:id', protect, async (req, res) => {
    try {
        const session = await StudySession.findOne({
            _id: req.params.id,
            userId: req.user._id
        });

        if (!session) {
            return res.status(404).json({ message: 'Session not found' });
        }

        // Update fields
        if (req.body.startTime) session.startTime = new Date(req.body.startTime);
        if (req.body.endTime) session.endTime = new Date(req.body.endTime);
        if (req.body.subjectId) session.subjectId = req.body.subjectId;

        const updatedSession = await session.save();
        const populatedSession = await StudySession.findById(updatedSession._id)
            .populate('subjectId', 'title color');

        res.json(populatedSession);
    } catch (error) {
        if (error.message.includes('cannot exceed 9 hours')) {
            return res.status(400).json({ message: error.message });
        }
        res.status(500).json({ message: error.message });
    }
});

// @route   DELETE /api/sessions/:id
// @desc    Delete a study session
// @access  Private
router.delete('/:id', protect, async (req, res) => {
    try {
        const session = await StudySession.findOne({
            _id: req.params.id,
            userId: req.user._id
        });

        if (!session) {
            return res.status(404).json({ message: 'Session not found' });
        }

        await session.deleteOne();
        res.json({ message: 'Session removed' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
