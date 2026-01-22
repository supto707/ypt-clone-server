const mongoose = require('mongoose');

const setupSocket = (io) => {
    // Store active users and their sessions
    const activeUsers = new Map(); // userId -> { socketId, groupIds, sessionData }

    io.on('connection', (socket) => {
        console.log('New client connected:', socket.id);

        // Authenticate socket connection
        socket.on('authenticate', async (userId) => {
            const User = require('../models/User');
            const GroupMember = require('../models/GroupMember');
            const StudySession = require('../models/StudySession');
            const { startOfDay, endOfDay } = require('date-fns');

            try {
                const user = await User.findById(userId);
                const memberships = await GroupMember.find({ userId });
                const groupIds = memberships.map(m => m.groupId.toString());

                // PRESERVE existing session data or fetch from DB
                const existingData = activeUsers.get(userId) || {};
                let sessionData = existingData.sessionData || null;

                if (!sessionData) {
                    // Try to fetch active session from DB
                    const activeDbSession = await StudySession.findOne({ userId, isActive: true })
                        .populate('subjectId', 'title color');

                    if (activeDbSession) {
                        // Calculate accumulated time for today
                        const now = new Date();
                        const start = startOfDay(now);
                        const end = endOfDay(now);

                        let accumulatedSeconds = 0;
                        const results = await StudySession.aggregate([
                            {
                                $match: {
                                    userId: new mongoose.Types.ObjectId(userId),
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
                        accumulatedSeconds = results.length > 0 ? results[0].totalMinutes * 60 : 0;

                        sessionData = {
                            sessionId: activeDbSession._id,
                            subjectId: activeDbSession.subjectId._id,
                            subjectTitle: activeDbSession.subjectId.title,
                            subjectColor: activeDbSession.subjectId.color,
                            startTime: activeDbSession.startTime,
                            accumulatedSeconds
                        };
                    }
                }

                socket.userId = userId;
                activeUsers.set(userId, {
                    socketId: socket.id,
                    groupIds: groupIds, // Pre-populate groups
                    sessionData: sessionData,
                    privacy: user?.settings?.privacy || existingData.privacy || {
                        showStudyStatus: true,
                        showSubjectName: true,
                        shareAnalytics: true
                    }
                });

                // Join all group rooms automatically
                groupIds.forEach(id => {
                    socket.join(`group:${id}`);
                });

                console.log(`User ${userId} authenticated (socket: ${socket.id}). Session active: ${!!sessionData}`);
            } catch (err) {
                console.error('Socket auth error:', err);
            }
        });

        // Join group rooms
        socket.on('joinGroup', (groupId) => {
            if (!socket.userId) {
                return socket.emit('error', { message: 'Not authenticated' });
            }

            socket.join(`group:${groupId}`);

            const userData = activeUsers.get(socket.userId);
            if (userData && !userData.groupIds.includes(groupId)) {
                userData.groupIds.push(groupId);
            }

            // Notify group members that user joined
            socket.to(`group:${groupId}`).emit('userJoined', {
                userId: socket.userId,
                groupId
            });

            console.log(`User ${socket.userId} joined group ${groupId}`);
        });

        // Leave group room
        socket.on('leaveGroup', (groupId) => {
            socket.leave(`group:${groupId}`);

            const userData = activeUsers.get(socket.userId);
            if (userData) {
                userData.groupIds = userData.groupIds.filter(id => id !== groupId);
            }

            socket.to(`group:${groupId}`).emit('userLeft', {
                userId: socket.userId,
                groupId
            });

            console.log(`User ${socket.userId} left group ${groupId}`);
        });

        // Session started
        socket.on('sessionStarted', async (data) => {
            if (!socket.userId) {
                return socket.emit('error', { message: 'Not authenticated' });
            }

            const { sessionId, subjectId, subjectTitle, subjectColor, startTime } = data;

            // Fetch cumulative time for today before this session
            const StudySession = require('../models/StudySession');
            const { startOfDay, endOfDay } = require('date-fns');
            const now = new Date();
            const start = startOfDay(now);
            const end = endOfDay(now);

            const mongoose = require('mongoose');
            let accumulatedSeconds = 0;
            try {
                const results = await StudySession.aggregate([
                    {
                        $match: {
                            userId: new mongoose.Types.ObjectId(socket.userId),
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
                accumulatedSeconds = results.length > 0 ? results[0].totalMinutes * 60 : 0;
            } catch (err) {
                console.error('Failed to aggregate session time:', err);
            }

            const userData = activeUsers.get(socket.userId);
            if (userData) {
                userData.sessionData = {
                    sessionId,
                    subjectId,
                    subjectTitle,
                    subjectColor,
                    startTime,
                    accumulatedSeconds // Send this to help frontend calculate total day time live
                };

                // Broadcast to all groups user is in
                if (userData.privacy?.showStudyStatus !== false) {
                    userData.groupIds.forEach(groupId => {
                        io.to(`group:${groupId}`).emit('userStartedStudying', {
                            userId: socket.userId,
                            groupId,
                            sessionData: {
                                ...userData.sessionData,
                                subjectTitle: userData.privacy?.showSubjectName !== false ? userData.sessionData.subjectTitle : "Private Subject"
                            }
                        });
                    });
                }
            }

            console.log(`User ${socket.userId} started session ${sessionId}`);
        });

        // Session stopped
        socket.on('sessionStopped', async (data) => {
            if (!socket.userId) {
                return socket.emit('error', { message: 'Not authenticated' });
            }

            const { sessionId, duration } = data;

            const userData = activeUsers.get(socket.userId);
            if (userData) {
                // Calculate updated total for today
                const mongoose = require('mongoose');
                const { startOfDay, endOfDay } = require('date-fns');
                const now = new Date();
                const start = startOfDay(now);
                const end = endOfDay(now);

                let dailyTotalSeconds = 0;
                try {
                    const results = await StudySession.aggregate([
                        {
                            $match: {
                                userId: new mongoose.Types.ObjectId(socket.userId),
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
                    dailyTotalSeconds = results.length > 0 ? results[0].totalMinutes * 60 : 0;
                } catch (err) {
                    console.error('Failed to get updated daily total:', err);
                }

                // Broadcast to all groups
                userData.groupIds.forEach(groupId => {
                    io.to(`group:${groupId}`).emit('userStoppedStudying', {
                        userId: socket.userId,
                        groupId,
                        sessionId,
                        duration,
                        dailyTotalSeconds
                    });
                });

                userData.sessionData = null;
            }

            console.log(`User ${socket.userId} stopped session ${sessionId}`);
        });

        // User idle status
        socket.on('userIdle', () => {
            if (!socket.userId) return;
            const userData = activeUsers.get(socket.userId);
            if (userData) {
                userData.groupIds.forEach(groupId => {
                    io.to(`group:${groupId}`).emit('userStatusUpdate', {
                        userId: socket.userId,
                        status: 'Idle'
                    });
                });
            }
        });

        // User active status
        socket.on('userActive', () => {
            if (!socket.userId) return;
            const userData = activeUsers.get(socket.userId);
            if (userData) {
                userData.groupIds.forEach(groupId => {
                    io.to(`group:${groupId}`).emit('userStatusUpdate', {
                        userId: socket.userId,
                        status: 'Active'
                    });
                });
            }
        });

        // Group chat message
        socket.on('groupMessage', async (data) => {
            if (!socket.userId) {
                return socket.emit('error', { message: 'Not authenticated' });
            }

            const { groupId, message, username } = data;
            const GroupMessage = require('../models/GroupMessage');

            try {
                // Save to database
                const newMessage = await GroupMessage.create({
                    groupId,
                    userId: socket.userId,
                    username,
                    message
                });

                io.to(`group:${groupId}`).emit('newGroupMessage', {
                    _id: newMessage._id,
                    groupId,
                    userId: socket.userId,
                    username,
                    message,
                    createdAt: newMessage.createdAt
                });

                console.log(`User ${socket.userId} saved and sent message to group ${groupId}`);
            } catch (err) {
                console.error('Failed to save group message:', err);
                io.to(`group:${groupId}`).emit('newGroupMessage', {
                    groupId,
                    userId: socket.userId,
                    username,
                    message,
                    timestamp: new Date()
                });
            }
        });

        // Typing indicator
        socket.on('typing', (data) => {
            const { groupId, isTyping, username } = data;
            socket.to(`group:${groupId}`).emit('userTyping', {
                userId: socket.userId,
                username,
                isTyping
            });
        });

        // Admin Announcement
        socket.on('adminAnnouncement', async (data) => {
            const { groupId, message, type } = data;
            try {
                const GroupMember = require('../models/GroupMember');
                const membership = await GroupMember.findOne({
                    groupId,
                    userId: socket.userId,
                    role: 'leader'
                });

                if (membership) {
                    io.to(`group:${groupId}`).emit('groupAnnouncement', {
                        message,
                        type: type || 'info',
                        timestamp: new Date()
                    });
                }
            } catch (error) {
                console.error('Announcement error:', error);
            }
        });

        // Get group status (who is online and what are they doing)
        socket.on('getGroupStatus', async (groupId) => {
            const onlineMembers = [];

            // Helper to get user details (could be optimized to batch fetch if needed, 
            // but for now we trust activeUsers map has the IDs and we might need to fetch names if not stored)
            // Actually, we need username/profilePic. activeUsers doesn't store them by default.
            // We should probably fetch them from DB or trust the client to have them if we only send IDs.
            // BETTER APPROACH: Fetch user details for the IDs found.
            const User = require('../models/User');

            const onlineUserIds = [];

            for (const [userId, userData] of activeUsers.entries()) {
                if (userData.groupIds.includes(groupId)) {
                    onlineUserIds.push(userId);
                }
            }

            if (onlineUserIds.length > 0) {
                try {
                    const users = await User.find({ _id: { $in: onlineUserIds } }, 'username profilePic');
                    const userMap = new Map(users.map(u => [u._id.toString(), u]));

                    for (const userId of onlineUserIds) {
                        const userData = activeUsers.get(userId);
                        const userDb = userMap.get(userId);

                        if (userData && userDb) {
                            // Determine status
                            let status = 'Online';
                            if (userData.status === 'Idle') status = 'Idle';
                            if (userData.sessionData) status = 'Studying';

                            onlineMembers.push({
                                userId,
                                username: userDb.username,
                                profilePic: userDb.profilePic,
                                status, // 'Online', 'Idle', 'Studying'
                                sessionData: userData.sessionData ? {
                                    ...userData.sessionData,
                                    subjectTitle: userData.privacy?.showSubjectName !== false ? userData.sessionData.subjectTitle : "Private Subject"
                                } : null
                            });
                        }
                    }
                } catch (err) {
                    console.error('Error fetching online group members:', err);
                }
            }

            console.log(`[getGroupStatus] Sending status for group ${groupId}:`, onlineMembers.map(m => ({
                userId: m.userId,
                username: m.username,
                status: m.status,
                hasSessionData: !!m.sessionData
            })));

            socket.emit('groupStatus', {
                groupId,
                onlineMembers // Renamed from studyingUsers to reflect broader scope
            });
        });

        // Disconnect
        socket.on('disconnect', () => {
            if (socket.userId) {
                const userData = activeUsers.get(socket.userId);

                if (userData) {
                    // Notify all groups
                    userData.groupIds.forEach(groupId => {
                        socket.to(`group:${groupId}`).emit('userDisconnected', {
                            userId: socket.userId,
                            groupId
                        });
                    });

                    activeUsers.delete(socket.userId);
                }

                console.log(`User ${socket.userId} disconnected`);
            }
        });
    });

    return io;
};

module.exports = setupSocket;
