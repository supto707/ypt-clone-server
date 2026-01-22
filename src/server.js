require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const connectDB = require('./config/database');
const setupSocket = require('./config/socket');
const errorHandler = require('./middleware/errorHandler');

// Import routes
const authRoutes = require('./routes/auth');
const subjectRoutes = require('./routes/subjects');
const taskRoutes = require('./routes/tasks');
const sessionRoutes = require('./routes/sessions');
const groupRoutes = require('./routes/groups');
const rankingRoutes = require('./routes/rankings');
const statsRoutes = require('./routes/stats');
const userRoutes = require('./routes/users');
const ddayRoutes = require('./routes/ddays');


// Initialize Express app
const app = express();
const server = http.createServer(app);

// Helper to sanitize URL
const getClientUrl = () => {
    const url = process.env.CLIENT_URL || 'http://localhost:3000';
    return url.replace(/\/+$/, ''); // specific fix for Vercel trailing slash issues
};

// Initialize Socket.IO
const io = new Server(server, {
    cors: {
        origin: process.env.NODE_ENV === 'development'
            ? [getClientUrl(), 'http://localhost:3000', 'http://127.0.0.1:3000']
            : getClientUrl(),
        methods: ['GET', 'POST'],
        credentials: true
    }
});

// Connect to MongoDB
connectDB();

// Middleware
const corsOptions = {
    origin: process.env.NODE_ENV === 'development'
        ? [getClientUrl(), 'http://localhost:3000', 'http://127.0.0.1:3000']
        : getClientUrl(),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
};

app.use(cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use((req, res, next) => {
    console.log(`${req.method} ${req.path}`);
    next();
});

// Health check route
app.get('/health', (req, res) => {
    res.json({ status: 'OK', message: 'YPT Server is running' });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/subjects', subjectRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/sessions', sessionRoutes);
app.use('/api/groups', groupRoutes);
app.use('/api/rankings', rankingRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/users', userRoutes);
app.use('/api/ddays', ddayRoutes);


// 404 handler
app.use((req, res) => {
    res.status(404).json({ message: 'Route not found' });
});

// Error handler (must be last)
app.use(errorHandler);

// Setup Socket.IO
setupSocket(io);

// Make io accessible to routes if needed
app.set('io', io);

// Start server
const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
    console.log(`\n🚀 YPT Server running on port ${PORT}`);
    console.log(`📡 Socket.IO ready for connections`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`🔗 Client URL: ${process.env.CLIENT_URL || 'http://localhost:3000'}\n`);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
    console.error('Unhandled Promise Rejection:', err);
    server.close(() => process.exit(1));
});
