const express = require('express');
const router = express.Router();
const StudySession = require('../models/StudySession');
const { protect } = require('../middleware/auth');
const { startOfDay, endOfDay, startOfMonth, endOfMonth, eachDayOfInterval } = require('date-fns');

// @route   GET /api/stats
// @desc    Get user statistics
// @access  Private
router.get('/', protect, async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        // Default to current month if no dates provided
        const start = startDate ? new Date(startDate) : startOfMonth(new Date());
        const end = endDate ? new Date(endDate) : endOfMonth(new Date());

        // Get all sessions in date range
        const sessions = await StudySession.find({
            userId: req.user._id,
            startTime: { $gte: start, $lte: end },
            isActive: false
        }).populate('subjectId', 'title color');

        // Calculate total time
        const totalMinutes = sessions.reduce((sum, session) => sum + session.duration, 0);

        // Group by date
        const dailyStats = {};
        sessions.forEach(session => {
            const dateKey = startOfDay(session.startTime).toISOString().split('T')[0];
            if (!dailyStats[dateKey]) {
                dailyStats[dateKey] = {
                    date: dateKey,
                    totalMinutes: 0,
                    sessionCount: 0,
                    subjects: {}
                };
            }
            dailyStats[dateKey].totalMinutes += session.duration;
            dailyStats[dateKey].sessionCount += 1;

            const subjectTitle = session.subjectId?.title || 'Unknown';
            if (!dailyStats[dateKey].subjects[subjectTitle]) {
                dailyStats[dateKey].subjects[subjectTitle] = {
                    minutes: 0,
                    color: session.subjectId?.color || '#3B82F6'
                };
            }
            dailyStats[dateKey].subjects[subjectTitle].minutes += session.duration;
        });

        // Fill in missing days with zero
        const allDays = eachDayOfInterval({ start, end });
        const calendarData = allDays.map(day => {
            const dateKey = day.toISOString().split('T')[0];
            return dailyStats[dateKey] || {
                date: dateKey,
                totalMinutes: 0,
                sessionCount: 0,
                subjects: {}
            };
        });

        // Group by subject
        const subjectStats = {};
        sessions.forEach(session => {
            const subjectId = session.subjectId?._id?.toString() || 'unknown';
            const subjectTitle = session.subjectId?.title || 'Unknown';
            const subjectColor = session.subjectId?.color || '#3B82F6';

            if (!subjectStats[subjectId]) {
                subjectStats[subjectId] = {
                    subjectId,
                    title: subjectTitle,
                    color: subjectColor,
                    totalMinutes: 0,
                    sessionCount: 0
                };
            }
            subjectStats[subjectId].totalMinutes += session.duration;
            subjectStats[subjectId].sessionCount += 1;
        });

        res.json({
            totalMinutes,
            totalHours: (totalMinutes / 60).toFixed(2),
            totalSessions: sessions.length,
            calendarData,
            subjectStats: Object.values(subjectStats),
            dateRange: {
                start: start.toISOString(),
                end: end.toISOString()
            }
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   GET /api/stats/today
// @desc    Get today's statistics
// @access  Private
router.get('/today', protect, async (req, res) => {
    try {
        const start = startOfDay(new Date());
        const end = endOfDay(new Date());

        const sessions = await StudySession.find({
            userId: req.user._id,
            startTime: { $gte: start, $lte: end },
            isActive: false
        }).populate('subjectId', 'title color');

        const totalMinutes = sessions.reduce((sum, session) => sum + session.duration, 0);

        // Get active session if any
        const activeSession = await StudySession.findOne({
            userId: req.user._id,
            isActive: true
        }).populate('subjectId', 'title color');

        res.json({
            totalMinutes,
            totalHours: (totalMinutes / 60).toFixed(2),
            sessionCount: sessions.length,
            sessions,
            activeSession,
            streak: await calculateStreak(req.user._id),
            badges: await calculateBadges(req.user._id)
        });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

async function calculateStreak(userId) {
    const sessions = await StudySession.find({ userId, isActive: false })
        .sort({ startTime: -1 });

    if (sessions.length === 0) return 0;

    let streak = 0;
    let currentDate = startOfDay(new Date());

    // Check if user studied today
    const lastSessionDate = startOfDay(sessions[0].startTime);
    const diff = (currentDate - lastSessionDate) / (1000 * 60 * 60 * 24);

    if (diff > 1) return 0; // Streak broken

    const studyDates = new Set(sessions.map(s => startOfDay(s.startTime).toISOString()));
    const sortedDates = Array.from(studyDates).sort((a, b) => new Date(b) - new Date(a));

    let checkDate = lastSessionDate;
    for (let i = 0; i < sortedDates.length; i++) {
        const d = new Date(sortedDates[i]);
        const expectedDate = new Date(lastSessionDate);
        expectedDate.setDate(lastSessionDate.getDate() - i);

        if (d.getTime() === expectedDate.getTime()) {
            streak++;
        } else {
            break;
        }
    }

    return streak;
}

async function calculateBadges(userId) {
    const sessions = await StudySession.find({ userId, isActive: false });
    const totalMinutes = sessions.reduce((sum, s) => sum + s.duration, 0);
    const totalHours = totalMinutes / 60;

    const badges = [];
    if (totalHours >= 1) badges.push({ id: '1h', title: 'Novice', icon: '🌱' });
    if (totalHours >= 10) badges.push({ id: '10h', title: 'Committed', icon: '🔥' });
    if (totalHours >= 50) badges.push({ id: '50h', title: 'Scholar', icon: '📚' });
    if (totalHours >= 100) badges.push({ id: '100h', title: 'Master', icon: '👑' });

    return badges;
}

module.exports = router;
