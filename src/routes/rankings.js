const express = require('express');
const router = express.Router();
const StudySession = require('../models/StudySession');
const User = require('../models/User');
const { protect } = require('../middleware/auth');
const { startOfDay, endOfDay, startOfWeek, endOfWeek, startOfMonth, endOfMonth } = require('date-fns');

// @route   GET /api/rankings
// @desc    Get rankings (daily/weekly/monthly)
// @access  Private
router.get('/', protect, async (req, res) => {
    try {
        const { period = 'daily', category = 'global', gradeLevel, timeZone } = req.query;

        // Determine date range
        let startDate, endDate;
        const now = new Date();

        switch (period) {
            case 'daily':
                startDate = startOfDay(now);
                endDate = endOfDay(now);
                break;
            case 'weekly':
                startDate = startOfWeek(now, { weekStartsOn: 1 }); // Monday
                endDate = endOfWeek(now, { weekStartsOn: 1 });
                break;
            case 'monthly':
                startDate = startOfMonth(now);
                endDate = endOfMonth(now);
                break;
            default:
                startDate = startOfDay(now);
                endDate = endOfDay(now);
        }

        // Build user filter
        const userFilter = {};
        if (category === 'grade' && gradeLevel) {
            userFilter.gradeLevel = gradeLevel;
        }
        if (category === 'timezone' && timeZone) {
            userFilter.timeZone = timeZone;
        }

        // Only include users who share analytics
        userFilter['settings.privacy.shareAnalytics'] = { $ne: false };

        // Get users matching filter
        const users = await User.find(userFilter).select('_id username gradeLevel timeZone profilePic');
        const userIds = users.map(u => u._id);

        // Aggregate study time for each user
        const rankings = await StudySession.aggregate([
            {
                $match: {
                    userId: { $in: userIds },
                    startTime: { $gte: startDate, $lte: endDate },
                    isActive: false
                }
            },
            {
                $group: {
                    _id: '$userId',
                    totalMinutes: { $sum: '$duration' }
                }
            },
            {
                $sort: { totalMinutes: -1 }
            },
            {
                $limit: 100
            }
        ]);

        // Populate user details
        const rankedUsers = await Promise.all(
            rankings.map(async (rank, index) => {
                const user = users.find(u => u._id.toString() === rank._id.toString());
                return {
                    rank: index + 1,
                    userId: rank._id,
                    username: user?.username || 'Unknown',
                    gradeLevel: user?.gradeLevel,
                    timeZone: user?.timeZone,
                    profilePic: user?.profilePic,
                    totalMinutes: rank.totalMinutes,
                    totalHours: (rank.totalMinutes / 60).toFixed(2),
                    isCurrentUser: rank._id.toString() === req.user._id.toString()
                };
            })
        );

        // Find current user's rank if not in top 100
        const currentUserRank = rankedUsers.find(r => r.isCurrentUser);
        let currentUserData = null;

        if (!currentUserRank) {
            const userSessions = await StudySession.aggregate([
                {
                    $match: {
                        userId: req.user._id,
                        startTime: { $gte: startDate, $lte: endDate },
                        isActive: false
                    }
                },
                {
                    $group: {
                        _id: '$userId',
                        totalMinutes: { $sum: '$duration' }
                    }
                }
            ]);

            if (userSessions.length > 0) {
                const totalMinutes = userSessions[0].totalMinutes;
                const betterUsers = await StudySession.aggregate([
                    {
                        $match: {
                            userId: { $in: userIds },
                            startTime: { $gte: startDate, $lte: endDate },
                            isActive: false
                        }
                    },
                    {
                        $group: {
                            _id: '$userId',
                            totalMinutes: { $sum: '$duration' }
                        }
                    },
                    {
                        $match: {
                            totalMinutes: { $gt: totalMinutes }
                        }
                    }
                ]);

                currentUserData = {
                    rank: betterUsers.length + 1,
                    userId: req.user._id,
                    username: req.user.username,
                    gradeLevel: req.user.gradeLevel,
                    timeZone: req.user.timeZone,
                    totalMinutes,
                    totalHours: (totalMinutes / 60).toFixed(2),
                    isCurrentUser: true
                };
            }
        }

        res.json({
            period,
            category,
            startDate,
            endDate,
            rankings: rankedUsers,
            currentUser: currentUserRank || currentUserData
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
