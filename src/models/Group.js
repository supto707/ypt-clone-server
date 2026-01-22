const mongoose = require('mongoose');

const groupSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Group name is required'],
        trim: true,
        maxlength: [100, 'Group name cannot exceed 100 characters']
    },
    description: {
        type: String,
        trim: true,
        maxlength: [500, 'Description cannot exceed 500 characters'],
        default: ''
    },
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    isPublic: {
        type: Boolean,
        default: false
    },
    maxMembers: {
        type: Number,
        default: 50
    },
    rules: {
        type: String,
        default: ''
    },
    timeZone: {
        type: String,
        default: 'UTC'
    },
    inviteCode: {
        type: String,
        unique: true,
        sparse: true
    }
}, {
    timestamps: true
});

// Index for searching groups
groupSchema.index({ name: 'text', description: 'text' });

const Group = mongoose.model('Group', groupSchema);

module.exports = Group;
