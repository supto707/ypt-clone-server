const mongoose = require('mongoose');

const dDaySchema = new mongoose.Schema({
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    title: {
        type: String,
        required: true,
        trim: true
    },
    targetDate: {
        type: Date,
        required: true
    },
    color: {
        type: String,
        default: '#3B82F6'
    }
}, { timestamps: true });

module.exports = mongoose.model('DDay', dDaySchema);
