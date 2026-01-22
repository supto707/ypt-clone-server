const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const Task = require('../models/Task');
const { protect } = require('../middleware/auth');

// @route   GET /api/tasks
// @desc    Get all tasks for logged-in user
// @access  Private
router.get('/', protect, async (req, res) => {
    try {
        const { completed, subjectId, date } = req.query;
        const filter = { userId: req.user._id };

        if (completed !== undefined) {
            filter.completed = completed === 'true';
        }

        if (subjectId) {
            filter.subjectId = subjectId;
        }

        if (date) {
            const startOfDay = new Date(date);
            startOfDay.setHours(0, 0, 0, 0);
            const endOfDay = new Date(date);
            endOfDay.setHours(23, 59, 59, 999);
            filter.dueDate = { $gte: startOfDay, $lte: endOfDay };
        }

        const tasks = await Task.find(filter)
            .populate('subjectId', 'title color')
            .sort({ dueDate: 1, createdAt: -1 });

        res.json(tasks);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   POST /api/tasks
// @desc    Create new task
// @access  Private
router.post('/', [
    protect,
    body('title').trim().notEmpty().withMessage('Task title is required')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { title, subjectId, dueDate, priority } = req.body;

        const task = await Task.create({
            userId: req.user._id,
            title,
            subjectId: subjectId || null,
            dueDate: dueDate || null,
            priority: priority || 'medium'
        });

        const populatedTask = await Task.findById(task._id).populate('subjectId', 'title color');
        res.status(201).json(populatedTask);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   PUT /api/tasks/:id
// @desc    Update task
// @access  Private
router.put('/:id', protect, async (req, res) => {
    try {
        const task = await Task.findOne({ _id: req.params.id, userId: req.user._id });

        if (!task) {
            return res.status(404).json({ message: 'Task not found' });
        }

        task.title = req.body.title || task.title;
        task.completed = req.body.completed !== undefined ? req.body.completed : task.completed;
        task.dueDate = req.body.dueDate !== undefined ? req.body.dueDate : task.dueDate;
        task.priority = req.body.priority || task.priority;
        task.subjectId = req.body.subjectId !== undefined ? req.body.subjectId : task.subjectId;

        const updatedTask = await task.save();
        const populatedTask = await Task.findById(updatedTask._id).populate('subjectId', 'title color');
        res.json(populatedTask);
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

// @route   DELETE /api/tasks/:id
// @desc    Delete task
// @access  Private
router.delete('/:id', protect, async (req, res) => {
    try {
        const task = await Task.findOne({ _id: req.params.id, userId: req.user._id });

        if (!task) {
            return res.status(404).json({ message: 'Task not found' });
        }

        await task.deleteOne();
        res.json({ message: 'Task removed' });
    } catch (error) {
        res.status(500).json({ message: error.message });
    }
});

module.exports = router;
