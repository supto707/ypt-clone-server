const express = require('express');
const router = express.Router();
const User = require('../models/User');
const StudySession = require('../models/StudySession');
const Subject = require('../models/Subject');
const Task = require('../models/Task');
const DDay = require('../models/DDay');
const { protect } = require('../middleware/auth');

// @route   PUT /api/users/profile
// @desc    Update user profile
// @access  Private
router.put('/profile', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id);

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        user.username = req.body.username || user.username;
        user.profilePic = req.body.profilePic !== undefined ? req.body.profilePic : user.profilePic;
        user.timeZone = req.body.timeZone || user.timeZone;
        user.gradeLevel = req.body.gradeLevel || user.gradeLevel;

        const updatedUser = await user.save();
        res.json({
            _id: updatedUser._id,
            username: updatedUser.username,
            email: updatedUser.email,
            profilePic: updatedUser.profilePic,
            timeZone: updatedUser.timeZone,
            gradeLevel: updatedUser.gradeLevel,
            settings: updatedUser.settings
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   PUT /api/users/settings
// @desc    Update user settings
// @access  Private
router.put('/settings', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id);

        if (!user) {
            return res.status(404).json({ message: 'User not found' });
        }

        const currentSettings = user.settings ? user.settings.toObject() : {};

        user.settings = {
            ...currentSettings,
            ...req.body
        };

        const updatedUser = await user.save();
        res.json(updatedUser.settings);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   DELETE /api/users/erase-data
// @desc    Erase all user data (sessions, subjects, tasks, ddays)
// @access  Private
router.delete('/erase-data', protect, async (req, res) => {
    try {
        const userId = req.user._id;

        // Delete all related data
        await Promise.all([
            StudySession.deleteMany({ userId }),
            Subject.deleteMany({ userId }),
            Task.deleteMany({ userId }),
            DDay.deleteMany({ userId })
        ]);

        res.json({ message: 'All user data has been erased successfully' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
