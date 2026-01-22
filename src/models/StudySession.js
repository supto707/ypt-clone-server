const mongoose = require('mongoose');

const studySessionSchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    subjectId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Subject',
        required: true
    },
    startTime: {
        type: Date,
        required: true,
        index: true
    },
    endTime: {
        type: Date,
        default: null
    },
    duration: {
        type: Number, // Duration in minutes
        default: 0
    },
    focusMode: {
        type: Boolean,
        default: false
    },
    allowedAppsTime: {
        type: Number, // Time spent in allowed apps (minutes)
        default: 0
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

// Calculate duration before saving
studySessionSchema.pre('save', function (next) {
    if (this.endTime && this.startTime) {
        const durationMs = this.endTime - this.startTime;
        this.duration = Math.round(durationMs / (1000 * 60)); // Convert to minutes
        this.isActive = false;
    }
    next();
});

// Validation: prevent unrealistic sessions (max 9 hours)
studySessionSchema.pre('save', function (next) {
    if (this.duration > 540) { // 9 hours = 540 minutes
        const error = new Error('Study session cannot exceed 9 hours');
        return next(error);
    }
    next();
});

// Indexes for efficient queries
studySessionSchema.index({ userId: 1, startTime: -1 });
studySessionSchema.index({ userId: 1, isActive: 1 });

const StudySession = mongoose.model('StudySession', studySessionSchema);

module.exports = StudySession;
