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
        const { status, subjectId, date } = req.query;
        const filter = { userId: req.user._id };

        if (status) {
            filter.status = status;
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

        let tasks = await Task.find(filter)
            .populate('subjectId', 'title color')
            .sort({ dueDate: 1, createdAt: -1 });

        // Lazy migration: convert completed to status
        const tasksToUpdate = [];
        tasks = tasks.map(task => {
            if (!task.status) {
                // Migrate old completed field to new status field
                task.status = task.completed ? 'done' : 'todo';
                tasksToUpdate.push(task);
            }
            return task;
        });

        // Save migrated tasks in background
        if (tasksToUpdate.length > 0) {
            Promise.all(tasksToUpdate.map(t => t.save())).catch(err =>
                console.error('Migration error:', err)
            );
        }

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

        const { title, subjectId, dueDate, priority, status } = req.body;

        const task = await Task.create({
            userId: req.user._id,
            title,
            subjectId: subjectId || null,
            dueDate: dueDate || null,
            priority: priority || 'medium',
            status: status || 'todo'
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
        task.status = req.body.status || task.status;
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
