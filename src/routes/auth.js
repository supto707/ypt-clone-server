const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const { protect } = require('../middleware/auth');

// Generate JWT Token
const generateToken = (id) => {
    return jwt.sign({ id }, process.env.JWT_SECRET, {
        expiresIn: '30d'
    });
};

// @route   POST /api/auth/register
// @desc    Register new user
// @access  Public
router.post('/register', [
    body('username').trim().isLength({ min: 3, max: 30 }).withMessage('Username must be 3-30 characters'),
    body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
    body('timeZone').optional().isString(),
    body('gradeLevel').optional().isIn(['Elementary', 'Middle School', 'High School', 'University', 'Other'])
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { username, email, password, timeZone, gradeLevel } = req.body;

        // Check if user exists
        const userExists = await User.findOne({ $or: [{ email }, { username }] });
        if (userExists) {
            return res.status(400).json({ message: 'User already exists with this email or username' });
        }

        // Create user
        const user = await User.create({
            username,
            email,
            passwordHash: password,
            timeZone: timeZone || 'UTC',
            gradeLevel: gradeLevel || 'Other'
        });

        if (user) {
            res.status(201).json({
                _id: user._id,
                username: user.username,
                email: user.email,
                timeZone: user.timeZone,
                gradeLevel: user.gradeLevel,
                settings: user.settings,
                token: generateToken(user._id)
            });
        } else {
            res.status(400).json({ message: 'Invalid user data' });
        }
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   POST /api/auth/login
// @desc    Authenticate user & get token
// @access  Public
router.post('/login', [
    body('email').isEmail().normalizeEmail().withMessage('Please provide a valid email'),
    body('password').notEmpty().withMessage('Password is required')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { email, password } = req.body;

        // Check for user
        const user = await User.findOne({ email });

        if (user && (await user.comparePassword(password))) {
            res.json({
                _id: user._id,
                username: user.username,
                email: user.email,
                timeZone: user.timeZone,
                gradeLevel: user.gradeLevel,
                settings: user.settings,
                token: generateToken(user._id)
            });
        } else {
            res.status(401).json({ message: 'Invalid email or password' });
        }
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   GET /api/auth/me
// @desc    Get current user
// @access  Private
router.get('/me', protect, async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select('-passwordHash');
        res.json(user);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   POST /api/auth/social-login
// @desc    Social login (Google/GitHub)
// @access  Public
router.post('/social-login', async (req, res) => {
    console.log('--- Social Login Request Received ---');
    console.log('Body:', req.body);
    try {
        const { email, username, profilePic, socialId, provider } = req.body;

        if (!email || !socialId || !provider) {
            return res.status(400).json({ message: 'Please provide email, socialId and provider' });
        }

        // Check if user exists
        let user = await User.findOne({ email });

        if (user) {
            // Update user if they didn't have social info before or just update profile pic
            if (!user.socialId) {
                user.socialId = socialId;
                user.provider = provider;
            }
            if (profilePic) user.profilePic = profilePic;
            await user.save();
        } else {
            // Create user
            // Generate a random username if not provided or if duplicate
            let finalUsername = username || email.split('@')[0];
            const usernameExists = await User.findOne({ username: finalUsername });
            if (usernameExists) {
                finalUsername = `${finalUsername}${Math.floor(Math.random() * 1000)}`;
            }

            user = await User.create({
                username: finalUsername,
                email,
                socialId,
                provider,
                profilePic: profilePic || '',
                passwordHash: Math.random().toString(36).slice(-10), // Random pass for social users
                timeZone: req.body.timeZone || 'UTC',
                gradeLevel: req.body.gradeLevel || 'Other'
            });
        }

        res.json({
            _id: user._id,
            username: user.username,
            email: user.email,
            profilePic: user.profilePic,
            settings: user.settings,
            token: generateToken(user._id)
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
