const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const Group = require('../models/Group');
const GroupMember = require('../models/GroupMember');
const StudySession = require('../models/StudySession');
const GroupMessage = require('../models/GroupMessage');
const { protect } = require('../middleware/auth');
const { startOfDay, endOfDay } = require('date-fns');

// @route   GET /api/groups
// @desc    Get all groups user is a member of
// @access  Private
router.get('/', protect, async (req, res) => {
    try {
        const memberships = await GroupMember.find({ userId: req.user._id })
            .populate({
                path: 'groupId',
                populate: { path: 'createdBy', select: 'username' }
            });

        const groups = await Promise.all(memberships.map(async (m) => {
            const memberCount = await GroupMember.countDocuments({ groupId: m.groupId._id });
            return {
                ...m.groupId.toObject(),
                memberRole: m.role,
                joinedAt: m.joinedAt,
                memberCount
            };
        }));

        res.json(groups);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   GET /api/groups/search
// @desc    Search for public groups
// @access  Private
router.get('/search', protect, async (req, res) => {
    try {
        const { q } = req.query;
        const filter = { isPublic: true };

        if (q) {
            filter.$text = { $search: q };
        }

        const groups = await Group.find(filter)
            .populate('createdBy', 'username')
            .limit(20);

        const groupsWithCounts = await Promise.all(groups.map(async (group) => {
            const memberCount = await GroupMember.countDocuments({ groupId: group._id });
            const isMember = await GroupMember.exists({ groupId: group._id, userId: req.user._id });
            return {
                ...group.toObject(),
                memberCount,
                isMember: !!isMember
            };
        }));

        res.json(groupsWithCounts);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   POST /api/groups
// @desc    Create a new group
// @access  Private
router.post('/', [
    protect,
    body('name').trim().notEmpty().withMessage('Group name is required'),
    body('description').optional().trim(),
    body('isPublic').optional().isBoolean(),
    body('rules').optional().trim(),
    body('timeZone').optional().trim()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { name, description, isPublic, rules, timeZone } = req.body;

        const group = await Group.create({
            name,
            description: description || '',
            createdBy: req.user._id,
            isPublic: isPublic || false,
            rules: rules || '',
            timeZone: timeZone || 'UTC'
        });

        // Add creator as leader
        await GroupMember.create({
            groupId: group._id,
            userId: req.user._id,
            role: 'leader'
        });

        const populatedGroup = await Group.findById(group._id)
            .populate('createdBy', 'username');

        res.status(201).json(populatedGroup);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   GET /api/groups/:id
// @desc    Get group details
// @access  Private
router.get('/:id', protect, async (req, res) => {
    try {
        const group = await Group.findById(req.params.id)
            .populate('createdBy', 'username');

        if (!group) {
            return res.status(404).json({ message: 'Group not found' });
        }

        // Check if user is a member
        const membership = await GroupMember.findOne({
            groupId: req.params.id,
            userId: req.user._id
        });

        if (!membership && !group.isPublic) {
            return res.status(403).json({ message: 'Access denied' });
        }

        res.json({
            ...group.toObject(),
            isMember: !!membership,
            memberRole: membership ? membership.role : null
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   PUT /api/groups/:id
// @desc    Update group (leader only)
// @access  Private
router.put('/:id', protect, async (req, res) => {
    try {
        const membership = await GroupMember.findOne({
            groupId: req.params.id,
            userId: req.user._id,
            role: 'leader'
        });

        if (!membership) {
            return res.status(403).json({ message: 'Only group leaders can update the group' });
        }

        const group = await Group.findById(req.params.id);

        if (!group) {
            return res.status(404).json({ message: 'Group not found' });
        }

        group.name = req.body.name || group.name;
        group.description = req.body.description !== undefined ? req.body.description : group.description;
        group.isPublic = req.body.isPublic !== undefined ? req.body.isPublic : group.isPublic;
        group.rules = req.body.rules !== undefined ? req.body.rules : group.rules;
        group.timeZone = req.body.timeZone || group.timeZone;

        const updatedGroup = await group.save();
        res.json(updatedGroup);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   DELETE /api/groups/:id
// @desc    Delete group (leader only)
// @access  Private
router.delete('/:id', protect, async (req, res) => {
    try {
        const membership = await GroupMember.findOne({
            groupId: req.params.id,
            userId: req.user._id,
            role: 'leader'
        });

        if (!membership) {
            return res.status(403).json({ message: 'Only group leaders can delete the group' });
        }

        const group = await Group.findById(req.params.id);

        if (!group) {
            return res.status(404).json({ message: 'Group not found' });
        }

        // Delete all memberships
        await GroupMember.deleteMany({ groupId: req.params.id });

        // Delete group
        await group.deleteOne();

        res.json({ message: 'Group removed' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   GET /api/groups/:id/members
// @desc    Get all members of a group
// @access  Private
router.get('/:id/members', protect, async (req, res) => {
    try {
        const members = await GroupMember.find({ groupId: req.params.id })
            .populate('userId', 'username profilePic gradeLevel')
            .sort({ role: -1, joinedAt: 1 });

        const now = new Date();
        const start = startOfDay(now);
        const end = endOfDay(now);

        const memberData = await Promise.all(members.map(async (member) => {
            // Get total finished sessions duration for today
            const mongoose = require('mongoose');
            const sessions = await StudySession.aggregate([
                {
                    $match: {
                        userId: new mongoose.Types.ObjectId(member.userId._id),
                        startTime: { $gte: start, $lte: end },
                        isActive: false
                    }
                },
                {
                    $group: {
                        _id: null,
                        totalMinutes: { $sum: '$duration' }
                    }
                }
            ]);

            const accumulatedSeconds = sessions.length > 0 ? sessions[0].totalMinutes * 60 : 0;

            return {
                ...member.toObject(),
                studyDuration: accumulatedSeconds // This is the base accumulated time for today
            };
        }));

        res.json(memberData);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   POST /api/groups/:id/members
// @desc    Join a group
// @access  Private
router.post('/:id/members', protect, async (req, res) => {
    try {
        const group = await Group.findById(req.params.id);

        if (!group) {
            return res.status(404).json({ message: 'Group not found' });
        }

        // Check if already a member
        const existingMember = await GroupMember.findOne({
            groupId: req.params.id,
            userId: req.user._id
        });

        if (existingMember) {
            return res.status(400).json({ message: 'You are already a member of this group' });
        }

        // Check member limit
        const memberCount = await GroupMember.countDocuments({ groupId: req.params.id });
        if (memberCount >= group.maxMembers) {
            return res.status(400).json({ message: 'Group has reached maximum members' });
        }

        const member = await GroupMember.create({
            groupId: req.params.id,
            userId: req.user._id,
            role: 'member'
        });

        const populatedMember = await GroupMember.findById(member._id)
            .populate('userId', 'username profilePic gradeLevel');

        res.status(201).json(populatedMember);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   DELETE /api/groups/:id/members/:userId
// @desc    Remove a member from group (leader only) or leave group
// @access  Private
router.delete('/:id/members/:userId', protect, async (req, res) => {
    try {
        const { id: groupId, userId } = req.params;

        // Check if user is removing themselves or if they're a leader
        const isSelf = userId === req.user._id.toString();

        if (!isSelf) {
            const leaderMembership = await GroupMember.findOne({
                groupId,
                userId: req.user._id,
                role: 'leader'
            });

            if (!leaderMembership) {
                return res.status(403).json({ message: 'Only group leaders can remove members' });
            }
        }

        const member = await GroupMember.findOne({ groupId, userId });

        if (!member) {
            return res.status(404).json({ message: 'Member not found' });
        }

        // Prevent removing the last leader
        if (member.role === 'leader') {
            const leaderCount = await GroupMember.countDocuments({ groupId, role: 'leader' });
            if (leaderCount === 1) {
                return res.status(400).json({ message: 'Cannot remove the last leader. Transfer leadership first.' });
            }
        }

        await member.deleteOne();
        res.json({ message: 'Member removed from group' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   GET /api/groups/:id/messages
// @desc    Get group chat history
// @access  Private
router.get('/:id/messages', protect, async (req, res) => {
    try {
        const messages = await GroupMessage.find({ groupId: req.params.id })
            .sort({ createdAt: -1 })
            .limit(50);

        res.json(messages.reverse());
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
