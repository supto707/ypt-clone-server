const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const Subject = require('../models/Subject');
const { protect } = require('../middleware/auth');

// @route   GET /api/subjects
// @desc    Get all subjects for logged-in user
// @access  Private
router.get('/', protect, async (req, res) => {
    try {
        const filter = { userId: req.user._id };
        if (req.query.includeArchived !== 'true') {
            filter.isArchived = { $ne: true };
        }
        const subjects = await Subject.find(filter).sort({ createdAt: -1 });
        res.json(subjects);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   POST /api/subjects
// @desc    Create new subject
// @access  Private
router.post('/', [
    protect,
    body('title').trim().notEmpty().withMessage('Subject title is required'),
    body('color').matches(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/).withMessage('Invalid color format')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { title, color } = req.body;

        const subject = await Subject.create({
            userId: req.user._id,
            title,
            color
        });

        res.status(201).json(subject);
    } catch (error) {
        if (error.code === 11000) {
            return res.status(400).json({ message: 'Subject with this title already exists' });
        }
        res.status(500).json({ message: error.message });
    }
});

// @route   PUT /api/subjects/:id
// @desc    Update subject
// @access  Private
router.put('/:id', protect, async (req, res) => {
    try {
        const subject = await Subject.findOne({ _id: req.params.id, userId: req.user._id });

        if (!subject) {
            return res.status(404).json({ message: 'Subject not found' });
        }

        subject.title = req.body.title || subject.title;
        subject.color = req.body.color || subject.color;
        if (req.body.isArchived !== undefined) {
            subject.isArchived = req.body.isArchived;
        }

        const updatedSubject = await subject.save();
        res.json(updatedSubject);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   DELETE /api/subjects/:id
// @desc    Delete subject
// @access  Private
router.delete('/:id', protect, async (req, res) => {
    try {
        const subject = await Subject.findOne({ _id: req.params.id, userId: req.user._id });

        if (!subject) {
            return res.status(404).json({ message: 'Subject not found' });
        }

        await subject.deleteOne();
        res.json({ message: 'Subject removed' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
