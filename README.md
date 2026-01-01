# 🎯 Conductor Platform - Getting Started Guide

Welcome to **Conductor**, a real-time collaborative product studio platform built with modern technologies including Remix, Express, WebSockets, and more.

## 📋 Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** 20 or higher
- **pnpm** 8 or higher (install with: `npm install -g pnpm`)
- **Docker** and **Docker Compose**
- **Git**
- **PostgreSQL client tools** (optional, for direct database access)

## 🚀 Quick Start (5 minutes)

### Step 1: Clone and Setup

```bash
cd conductor-platform

# Copy environment variables
cp .env.example .env

# Install dependencies
pnpm install
```

### Step 2: Start Infrastructure

```bash
# Start PostgreSQL, Redis, RabbitMQ, Kafka, and MinIO
docker-compose up -d

# Wait for services to be healthy (about 30 seconds)
docker-compose ps
```

### Step 3: Setup Database

```bash
# Run database migrations
cd packages/database
npx prisma migrate dev --name init

# Generate Prisma client
npx prisma generate

# (Optional) Seed with sample data
# npx prisma db seed
```

### Step 4: Start Application Services

Open 3 separate terminals and run:

```bash
# Terminal 1: Express API
cd apps/express-api
pnpm dev

# Terminal 2: WebSocket Service
cd services/realtime
pnpm dev

# Terminal 3: Background Worker
cd services/worker-jobs
pnpm dev
```

Or start all services at once from the root:

```bash
pnpm dev
```

### Step 5: Test the Services

**Check API Health:**
```bash
curl http://localhost:4000/health
```

**Test WebSocket:**
```javascript
// Use socket.io-client in browser console or Node.js
const socket = io('http://localhost:4001', {
  auth: { token: 'YOUR_JWT_TOKEN' }
});
```

## 📦 What's Included

### Services

- **Express API** (Port 4000): RESTful API for CRUD operations
- **WebSocket Service** (Port 4001): Real-time collaboration with Socket.io
- **Worker Service**: Background job processing with RabbitMQ

### Infrastructure

- **PostgreSQL** (Port 5432): Primary database
- **Redis** (Port 6379): Caching and pub/sub
- **RabbitMQ** (Port 5672, Management UI: 15672): Message queue
- **Kafka** (Port 9092): Event streaming
- **MinIO** (Port 9000, Console: 9001): S3-compatible object storage

### Management UIs

- **RabbitMQ Management**: http://localhost:15672 (user: `conductor`, pass: `conductor_dev_pass`)
- **MinIO Console**: http://localhost:9001 (user: `minioadmin`, pass: `minioadmin`)

## 🧪 Testing the API

### Register a New User

```bash
curl -X POST http://localhost:4000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "password123",
    "name": "Test User"
  }'
```

### Login

```bash
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "user@example.com",
    "password": "password123"
  }'
```

Save the `accessToken` from the response.

### Create a Workspace

```bash
curl -X POST http://localhost:4000/api/v1/workspaces \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -d '{
    "name": "My Workspace",
    "slug": "my-workspace"
  }'
```

### Get Your Workspaces

```bash
curl http://localhost:4000/api/v1/workspaces \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN"
```

## 🛠️ Development Workflow

### Database Changes

```bash
# Create a new migration
cd packages/database
npx prisma migrate dev --name your_migration_name

# Reset database (WARNING: deletes all data)
npx prisma migrate reset

# Open Prisma Studio (GUI for database)
npx prisma studio
```

### Viewing Logs

```bash
# View all containers
docker-compose logs -f

# View specific service
docker-compose logs -f postgres
docker-compose logs -f redis
docker-compose logs -f rabbitmq
```

### Stop Services

```bash
# Stop all Docker containers
docker-compose down

# Stop and remove volumes (WARNING: deletes data)
docker-compose down -v
```

## 📂 Project Structure

```
conductor-platform/
├── apps/
│   ├── remix-app/           # Frontend (to be created)
│   └── express-api/         # REST API server ✅
├── services/
│   ├── realtime/            # WebSocket server ✅
│   └── worker-jobs/         # Background workers ✅
├── packages/
│   ├── database/            # Prisma schema & client ✅
│   ├── shared/              # Shared utilities
│   └── config/              # Shared configs
├── infra/
│   ├── docker/              # Dockerfiles
│   ├── kubernetes/          # K8s manifests
│   └── terraform/           # Infrastructure as code
└── docker-compose.yml       # Local development ✅
```

## 🔐 Environment Variables

Key environment variables in `.env`:

```env
DATABASE_URL=postgresql://conductor:conductor_dev_pass@localhost:5432/conductor
REDIS_URL=redis://localhost:6379
RABBITMQ_URL=amqp://conductor:conductor_dev_pass@localhost:5672
JWT_SECRET=your-secret-key (CHANGE IN PRODUCTION!)
```

## 🎨 Next Steps

1. **Build the Remix Frontend**: Create the user-facing application
2. **Add Real-time Features**: Implement collaborative editing with Yjs
3. **Implement File Upload**: Integrate MinIO for file storage
4. **Add Tests**: Unit tests with Jest, E2E with Playwright
5. **Deploy to Kubernetes**: Use Helm charts for production deployment
6. **Set up CI/CD**: GitHub Actions for automated testing and deployment
7. **Add Observability**: Prometheus + Grafana for monitoring

## 📚 API Documentation

### Authentication Endpoints

- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login
- `POST /api/v1/auth/refresh` - Refresh access token
- `POST /api/v1/auth/logout` - Logout

### Workspace Endpoints (requires auth)

- `GET /api/v1/workspaces` - List workspaces
- `POST /api/v1/workspaces` - Create workspace
- `GET /api/v1/workspaces/:id` - Get workspace details

### Session Endpoints (requires auth)

- `GET /api/v1/sessions?workspaceId=X` - List sessions
- `POST /api/v1/sessions` - Create new session

### Document Endpoints (requires auth)

- `GET /api/v1/documents?workspaceId=X` - List documents
- `POST /api/v1/documents` - Create document
- `GET /api/v1/documents/:id` - Get document
- `PATCH /api/v1/documents/:id` - Update document

### WebSocket Events

**Client → Server:**
- `join-room` - Join a room
- `leave-room` - Leave a room
- `room-message` - Send message to room
- `join-document` - Start editing document
- `document-edit` - Send document changes
- `typing` - Typing indicator

**Server → Client:**
- `user-joined` - User joined room
- `user-left` - User left room
- `message` - New message in room
- `document-changes` - Document was edited
- `user-typing` - User is typing

## 🐛 Troubleshooting

### Port Already in Use

```bash
# Find and kill process using port 4000
netstat -ano | findstr :4000
taskkill /PID <PID> /F
```

### Docker Services Not Starting

```bash
# Remove all containers and start fresh
docker-compose down -v
docker-compose up -d
```

### Database Connection Issues

```bash
# Check if PostgreSQL is running
docker-compose ps postgres

# Check logs
docker-compose logs postgres
```

### Prisma Client Not Generated

```bash
cd packages/database
npx prisma generate
```

## 💡 Tips

- Use **Prisma Studio** (`npx prisma studio`) for easy database browsing
- Check **RabbitMQ Management UI** to monitor job queues
- Use **Redis CLI** to inspect cached data: `docker exec -it conductor-redis redis-cli`
- Enable **PostgreSQL query logging** for debugging: Add `['query']` to Prisma log config

## 📞 Support

For issues or questions:
- Check the implementation plan in `.gemini/antigravity/brain/`
- Review the Prisma schema in `packages/database/prisma/schema.prisma`
- Check service logs with `docker-compose logs`

---

**Happy Building! 🚀**
