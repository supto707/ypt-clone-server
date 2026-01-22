const express = require('express');
const router = express.Router();
const DDay = require('../models/DDay');
const { protect } = require('../middleware/auth');

// @route   GET /api/ddays
// @desc    Get all D-Days for user
// @access  Private
router.get('/', protect, async (req, res) => {
    try {
        const ddays = await DDay.find({ userId: req.user._id }).sort({ targetDate: 1 });
        res.json(ddays);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   POST /api/ddays
// @desc    Create a new D-Day
// @access  Private
router.post('/', protect, async (req, res) => {
    try {
        const { title, targetDate, color } = req.body;
        const dday = await DDay.create({
            userId: req.user._id,
            title,
            targetDate,
            color
        });
        res.status(201).json(dday);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   DELETE /api/ddays/:id
// @desc    Delete a D-Day
// @access  Private
router.delete('/:id', protect, async (req, res) => {
    try {
        const dday = await DDay.findOne({ _id: req.params.id, userId: req.user._id });
        if (!dday) return res.status(404).json({ message: 'D-Day not found' });

        await dday.deleteOne();
        res.json({ message: 'D-Day removed' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
