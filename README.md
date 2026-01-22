# YPT Server

Backend API for YPT (YeolPumTa) Study Timer Web Application.

## Setup

1. Install dependencies:
```bash
npm install
```

2. Create `.env` file (copy from `.env.example`):
```bash
cp .env.example .env
```

3. Update `.env` with your MongoDB URI and JWT secret:
```
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_secret_key
PORT=5000
CLIENT_URL=http://localhost:3000
NODE_ENV=development
```

4. Start the server:
```bash
# Development mode with auto-reload
npm run dev

# Production mode
npm start
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user
- `GET /api/auth/me` - Get current user (protected)

### Subjects
- `GET /api/subjects` - Get all subjects
- `POST /api/subjects` - Create subject
- `PUT /api/subjects/:id` - Update subject
- `DELETE /api/subjects/:id` - Delete subject

### Tasks
- `GET /api/tasks` - Get all tasks (with filters)
- `POST /api/tasks` - Create task
- `PUT /api/tasks/:id` - Update task
- `DELETE /api/tasks/:id` - Delete task

### Study Sessions
- `GET /api/sessions` - Get all sessions
- `POST /api/sessions/start` - Start study session
- `POST /api/sessions/stop` - Stop study session
- `GET /api/sessions/:id` - Get single session
- `PUT /api/sessions/:id` - Edit session
- `DELETE /api/sessions/:id` - Delete session

### Groups
- `GET /api/groups` - Get user's groups
- `GET /api/groups/search` - Search public groups
- `POST /api/groups` - Create group
- `GET /api/groups/:id` - Get group details
- `PUT /api/groups/:id` - Update group
- `DELETE /api/groups/:id` - Delete group
- `GET /api/groups/:id/members` - Get group members
- `POST /api/groups/:id/members` - Join group
- `DELETE /api/groups/:id/members/:userId` - Leave/remove member

### Rankings
- `GET /api/rankings` - Get rankings (daily/weekly/monthly)

### Statistics
- `GET /api/stats` - Get user statistics
- `GET /api/stats/today` - Get today's stats

## Socket.IO Events

### Client → Server
- `authenticate` - Authenticate socket connection
- `joinGroup` - Join a group room
- `leaveGroup` - Leave a group room
- `sessionStarted` - Notify session started
- `sessionStopped` - Notify session stopped
- `groupMessage` - Send group chat message
- `getGroupStatus` - Request group status

### Server → Client
- `userJoined` - User joined group
- `userLeft` - User left group
- `userStartedStudying` - User started studying
- `userStoppedStudying` - User stopped studying
- `newGroupMessage` - New chat message
- `groupStatus` - Group status response
- `userDisconnected` - User disconnected

## Tech Stack

- **Node.js** - Runtime environment
- **Express.js** - Web framework
- **MongoDB** - Database
- **Mongoose** - ODM
- **Socket.IO** - Real-time communication
- **JWT** - Authentication
- **bcryptjs** - Password hashing
