const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    username: {
        type: String,
        required: [true, 'Username is required'],
        unique: true,
        trim: true,
        minlength: [3, 'Username must be at least 3 characters'],
        maxlength: [30, 'Username cannot exceed 30 characters']
    },
    email: {
        type: String,
        required: [true, 'Email is required'],
        unique: true,
        lowercase: true,
        trim: true,
        match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email']
    },
    passwordHash: {
        type: String,
        required: function () { return !this.socialId; }, // Required only if not social login
        minlength: [6, 'Password must be at least 6 characters']
    },
    socialId: {
        type: String,
        unique: true,
        sparse: true // Allows multiple nulls (for non-social users)
    },
    provider: {
        type: String,
        enum: ['google', 'github', 'local'],
        default: 'local'
    },
    timeZone: {
        type: String,
        default: 'UTC',
        required: true
    },
    gradeLevel: {
        type: String,
        enum: ['Elementary', 'Middle School', 'High School', 'University', 'Other'],
        default: 'Other'
    },
    profilePic: {
        type: String,
        default: ''
    },
    settings: {
        onboardingCompleted: { type: Boolean, default: false },
        focusModeEnabled: { type: Boolean, default: true },
        allowedSites: [String],
        dailyGoalMinutes: { type: Number, default: 120 },
        privacy: {
            showStudyStatus: { type: Boolean, default: true },
            showSubjectName: { type: Boolean, default: true },
            shareAnalytics: { type: Boolean, default: true }
        }
    }
}, {
    timestamps: true
});

// Hash password before saving
userSchema.pre('save', async function (next) {
    if (!this.isModified('passwordHash')) {
        return next();
    }

    const salt = await bcrypt.genSalt(10);
    this.passwordHash = await bcrypt.hash(this.passwordHash, salt);
    next();
});

// Method to compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
    return await bcrypt.compare(candidatePassword, this.passwordHash);
};

// Index for faster queries
userSchema.index({ email: 1 });
userSchema.index({ username: 1 });

const User = mongoose.model('User', userSchema);

module.exports = User;
