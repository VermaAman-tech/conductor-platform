import { Server, Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import dotenv from 'dotenv';
import jwt from 'jsonwebtoken';
import { prisma } from '@conductor/database';
import { MongoClient } from 'mongodb';

dotenv.config({ path: '../../.env' });

const PORT = parseInt(process.env.WS_PORT || '4001');
const REDIS_URL = process.env.REDIS_URL || 'redis://localhost:6379';
const MONGODB_URL = process.env.MONGODB_URL || 'mongodb://localhost:27017';
const MONGODB_DB = process.env.MONGODB_DB || 'conductor';

// ============================================
// REDIS SETUP
// ============================================

const pubClient = new Redis(REDIS_URL);
const subClient = pubClient.duplicate();

pubClient.on('error', (err) => console.error('Redis Pub Client Error:', err));
subClient.on('error', (err) => console.error('Redis Sub Client Error:', err));

// ============================================
// SERVER SETUP
// ============================================

const io = new Server(PORT, {
    cors: {
        origin: process.env.CORS_ORIGIN || 'http://localhost:3000',
        credentials: true
    },
    adapter: createAdapter(pubClient, subClient)
});

// MongoDB client (for chat persistence)
let mongoClient: MongoClient | null = null;
let messagesCollection: any = null;

async function initMongo() {
    try {
        mongoClient = new MongoClient(MONGODB_URL);
        await mongoClient.connect();
        const db = mongoClient.db(MONGODB_DB);
        messagesCollection = db.collection('chat_messages');
        console.log(`🗄️  Connected to MongoDB ${MONGODB_URL}/${MONGODB_DB}`);
    } catch (err) {
        console.error('MongoDB connection error:', err);
        // Retry using 127.0.0.1 if the URL referenced localhost (addresses ::1 vs 127.0.0.1 issues on Windows)
        if (MONGODB_URL.includes('localhost')) {
            try {
                const fallback = MONGODB_URL.replace('localhost', '127.0.0.1');
                mongoClient = new MongoClient(fallback);
                await mongoClient.connect();
                const db = mongoClient.db(MONGODB_DB);
                messagesCollection = db.collection('chat_messages');
                console.log(`🗄️  Connected to MongoDB ${fallback}/${MONGODB_DB}`);
                return;
            } catch (err2) {
                console.error('MongoDB fallback connection error:', err2);
            }
        }

        mongoClient = null;
        messagesCollection = null;
    }
}

initMongo().catch((e) => console.error(e));

// ============================================
// AUTHENTICATION MIDDLEWARE
// ============================================

io.use(async (socket, next) => {
    try {
        const token = socket.handshake.auth.token;

        if (!token) {
            return next(new Error('Authentication token required'));
        }

        const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
        socket.data.userId = decoded.userId;
        socket.data.email = decoded.email;

        next();
    } catch (error) {
        next(new Error('Invalid token'));
    }
});

// ============================================
// CONNECTION HANDLERS
// ============================================

interface RoomMessage {
    roomId: string;
    message: string;
    metadata?: any;
}

interface DocumentEdit {
    documentId: string;
    changes: any;
    version: number;
}

io.on('connection', (socket: Socket) => {
    const userId = socket.data.userId;
    console.log(`✅ Client connected: ${socket.id} (User: ${userId})`);

    // ============================================
    // ROOM MANAGEMENT
    // ============================================

    /**
     * Join a room/session
     */
    socket.on('join-room', (roomId: string) => {
        socket.join(roomId);
        console.log(`📥 User ${userId} joined room ${roomId}`);

        // Broadcast to others in the room
        socket.to(roomId).emit('user-joined', {
            userId,
            socketId: socket.id,
            timestamp: new Date().toISOString()
        });

        // Send current room members
        io.in(roomId).allSockets().then((sockets) => {
            socket.emit('room-members', {
                count: sockets.size,
                members: Array.from(sockets)
            });
        });
    });

    /**
     * Leave a room/session
     */
    socket.on('leave-room', (roomId: string) => {
        socket.leave(roomId);
        console.log(`📤 User ${userId} left room ${roomId}`);

        socket.to(roomId).emit('user-left', {
            userId,
            socketId: socket.id,
            timestamp: new Date().toISOString()
        });
    });

    // ============================================
    // MESSAGING
    // ============================================

    /**
     * Send a message to a room
     */
    socket.on('room-message', async ({ roomId, message, metadata }: RoomMessage) => {
        console.log(`💬 Message from ${userId} in room ${roomId}`);

        // Save message to database
        try {
            const savedMessage = await prisma.message.create({
                data: {
                    sessionId: roomId,
                    userId,
                    content: message,
                    type: metadata?.type || 'text',
                    meta: metadata
                }
            });

            // Also persist to MongoDB (for flexible/denormalized storage)
            if (messagesCollection) {
                try {
                    const mongoDoc: any = {
                        sessionId: roomId,
                        userId,
                        content: message,
                        type: metadata?.type || 'text',
                        meta: metadata || null,
                        createdAt: new Date()
                    };
                    if (userObj) mongoDoc.user = userObj;
                    const insertRes = await messagesCollection.insertOne(mongoDoc);
                    console.log('Persisted message to MongoDB:', insertRes.insertedId?.toString());
                } catch (mongoErr) {
                    console.error('Failed to persist message to MongoDB:', mongoErr);
                }
            }
            // Fetch user details to include in the broadcast
            let userObj: any = null;
            try {
                const u = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true, avatar: true } });
                if (u) {
                    userObj = { id: String(u.id), name: u.name, email: u.email, avatar: u.avatar };
                }
            } catch (ue) {
                console.warn('Failed to load user for message broadcast', ue);
            }

            // Broadcast to all in room (including sender)
            io.to(roomId).emit('message', {
                id: String(savedMessage.id),
                userId: String(userId),
                user: userObj,
                message,
                metadata,
                timestamp: savedMessage.createdAt.toISOString()
            });
        } catch (err) {
            console.error('Failed to save message:', err);
            socket.emit('error', { message: 'Failed to save message' });
        }
    });

    // ============================================
    // COLLABORATIVE EDITING
    // ============================================

    /**
     * Document edit events
     */
    socket.on('document-edit', ({ documentId, changes, version }: DocumentEdit) => {
        console.log(`📝 Document edit: ${documentId} by ${userId}`);

        // Broadcast changes to others editing the same document
        socket.to(`doc:${documentId}`).emit('document-changes', {
            userId,
            changes,
            version,
            timestamp: new Date().toISOString()
        });
    });

    /**
     * Join document editing session
     */
    socket.on('join-document', (documentId: string) => {
        socket.join(`doc:${documentId}`);

        socket.to(`doc:${documentId}`).emit('user-joined-document', {
            documentId,
            userId,
            socketId: socket.id
        });
    });

    /**
     * Leave document editing session
     */
    socket.on('leave-document', (documentId: string) => {
        socket.leave(`doc:${documentId}`);

        socket.to(`doc:${documentId}`).emit('user-left-document', {
            documentId,
            userId,
            socketId: socket.id
        });
    });

    // ============================================
    // PRESENCE
    // ============================================

    /**
     * User typing indicator
     */
    socket.on('typing', ({ roomId, isTyping }: { roomId: string; isTyping: boolean }) => {
        socket.to(roomId).emit('user-typing', {
            userId,
            isTyping
        });
    });

    /**
     * Cursor position (for collaborative editing)
     */
    socket.on('cursor-move', ({ documentId, position }: { documentId: string; position: any }) => {
        socket.to(`doc:${documentId}`).emit('cursor-update', {
            userId,
            position
        });
    });

    // ============================================
    // DISCONNECT
    // ============================================

    socket.on('disconnect', () => {
        console.log(`❌ Client disconnected: ${socket.id} (User: ${userId})`);
    });
});

// ============================================
// START SERVER
// ============================================

console.log(`🔌 WebSocket server running on port ${PORT}`);
console.log(`📡 Redis adapter connected to ${REDIS_URL}`);
console.log(`🌐 CORS origin: ${process.env.CORS_ORIGIN || 'http://localhost:3000'}`);

export default io;
