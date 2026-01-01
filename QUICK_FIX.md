# Conductor Platform - Quick Fix Guide

## Issue: Missing Dependencies

You need to install Node.js first, then set up the project.

## Step-by-Step Solution

### 1. Install Node.js 20 LTS

**Download and install from:** https://nodejs.org/

- Choose the **LTS version (20.x)**
- Run the installer with default options
- **IMPORTANT:** Restart PowerShell after installation

### 2. Verify Installation

```powershell
# After restarting PowerShell
node --version  # Should show v20.x.x
npm --version   # Should show npm version
```

### 3. Install pnpm

```powershell
npm install -g pnpm
pnpm --version  # Verify it's installed
```

### 4. Set Up the Project

```powershell
cd "C:\Users\Aman Verma\Downloads\conductor-platform"

# Copy environment file
cp .env.example .env

# Install all dependencies
pnpm install

# Generate Prisma client
cd packages\database
npx prisma generate
cd ..\..

# Start Docker infrastructure (if not already running)
docker-compose up -d

# Wait for services to be ready (30 seconds)
Start-Sleep -Seconds 30

# Run database migrations
cd packages\database
npx prisma migrate dev --name init
cd ..\..
```

### 5. Start the Application

```powershell
# Start all services
pnpm dev
```

You should see:
- ✅ Express API on http://localhost:4000
- ✅ WebSocket on ws://localhost:4001  
- ✅ Remix Frontend on http://localhost:3000
- ✅ Background Worker running

### 6. Test the Application

Open browser and visit:
- **Frontend:** http://localhost:3000
- **Register:** http://localhost:3000/register
- **Login:** http://localhost:3000/login

---

## Alternative: If You Can't Install Node.js

If you can't install Node.js but have Docker, you can run everything in containers:

```powershell
# Build all Docker images
docker build -f infra/docker/Dockerfile.api -t conductor-api:dev .
docker build -f infra/docker/Dockerfile.realtime -t conductor-realtime:dev .
docker build -f infra/docker/Dockerfile.worker -t conductor-worker:dev .
docker build -f infra/docker/Dockerfile.remix -t conductor-remix:dev .

# Then update docker-compose.yml to include these services
```

---

## Troubleshooting

### Error: "pnpm not found"
```powershell
npm install -g pnpm
```

### Error: "Cannot find module .prisma/client"
```powershell
cd packages\database
npx prisma generate
```

### Error: "Docker not running"
- Start Docker Desktop
- Wait for it to fully start
- Run `docker ps` to verify

### Port Already in Use
```powershell
# Find process using port 4000
netstat -ano | findstr :4000
# Kill it
taskkill /PID <PID> /F
```

---

## Quick Start (After Node.js is installed)

```powershell
# One-time setup
pnpm install
cd packages\database && npx prisma generate && npx prisma migrate dev --name init && cd ..\..

# Every time
docker-compose up -d
pnpm dev
```

**Visit:** http://localhost:3000

---

## What You Get

When everything is running, you'll have:

✅ **Beautiful Landing Page** with glassmorphism design  
✅ **User Registration & Login** with JWT authentication  
✅ **Dashboard** to manage workspaces  
✅ **Real-time Features** via WebSockets  
✅ **Background Jobs** processing  
✅ **Production-ready** infrastructure

The platform is ready to scale! 🚀
