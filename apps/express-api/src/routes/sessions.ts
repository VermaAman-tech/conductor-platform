import { Router } from 'express';
import { prisma } from '@conductor/database';
import { MongoClient } from 'mongodb';
import dotenv from 'dotenv';

dotenv.config({ path: '../../.env' });

const MONGODB_URL = process.env.MONGODB_URL || 'mongodb://localhost:27017';
const MONGODB_DB = process.env.MONGODB_DB || 'conductor';

let mongoClient: MongoClient | null = null;
let messagesCollection: any = null;

async function initMongoClient() {
    try {
        mongoClient = new MongoClient(MONGODB_URL);
        await mongoClient.connect();
        messagesCollection = mongoClient.db(MONGODB_DB).collection('chat_messages');
        console.log('Express API: Connected to MongoDB', MONGODB_URL);
    } catch (err) {
        console.warn('Express API: MongoDB connection failed:', err);
        if (MONGODB_URL.includes('localhost')) {
            try {
                const fallback = MONGODB_URL.replace('localhost', '127.0.0.1');
                mongoClient = new MongoClient(fallback);
                await mongoClient.connect();
                messagesCollection = mongoClient.db(MONGODB_DB).collection('chat_messages');
                console.log('Express API: Connected to MongoDB fallback', fallback);
            } catch (e) {
                console.warn('Express API: MongoDB fallback failed:', e);
                mongoClient = null;
                messagesCollection = null;
            }
        }
    }
}

initMongoClient().catch(() => {});
import asyncHandler from 'express-async-handler';
import { authenticate, AuthRequest } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

/**
 * GET /api/v1/sessions
 * Get sessions for a workspace
 */
router.get('/', asyncHandler(async (req: AuthRequest, res) => {
    const { workspaceId } = req.query;

    const sessions = await prisma.liveSession.findMany({
        where: {
            workspaceId: workspaceId as string,
            endedAt: null
        },
        include: {
            _count: {
                select: {
                    messages: true
                }
            }
        },
        orderBy: {
            startedAt: 'desc'
        }
    });

    res.json({ sessions });
}));

/**
 * POST /api/v1/sessions
 * Create a new session
 */
router.post('/', asyncHandler(async (req: AuthRequest, res) => {
    const { workspaceId, topic, type } = req.body;

    const session = await prisma.liveSession.create({
        data: {
            workspaceId,
            topic,
            type: type || 'chat'
        }
    });

    res.status(201).json({ session });
}));


/**
 * POST /api/v1/sessions/:sessionId/close
 * Mark a session as ended
 */
router.post('/:sessionId/close', asyncHandler(async (req: AuthRequest, res) => {
    const { sessionId } = req.params;

    console.log('Closing session', sessionId, 'by user', req.user?.id || req.user);
    const session = await prisma.liveSession.update({
        where: { id: sessionId },
        data: { endedAt: new Date() }
    });

    // Also mark messages in Mongo as sessionClosed=true (best-effort)
    try {
        if (messagesCollection) {
            await messagesCollection.updateMany({ sessionId }, { $set: { sessionClosed: true } });
        }
    } catch (e) {
        console.warn('Failed to mark mongo messages as closed:', e);
    }

    res.json({ success: true, session });
}));

/**
 * GET /api/v1/sessions/:sessionId/messages
 * Return recent messages for a session
 */
router.get('/:sessionId/messages', asyncHandler(async (req: AuthRequest, res) => {
    const { sessionId } = req.params;
    // Prefer MongoDB for chat history if available (denormalized store)
    if (messagesCollection) {
        try {
            const docs = await messagesCollection.find({ sessionId }).sort({ createdAt: 1 }).limit(1000).toArray();
            const mapped = docs.map((d: any) => ({
                id: String(d._id),
                sessionId: String(d.sessionId),
                userId: String(d.userId),
                content: d.content,
                type: d.type,
                meta: d.meta,
                createdAt: d.createdAt ? (new Date(d.createdAt)).toISOString() : null,
                user: d.user || null
            }));
            return res.json({ messages: mapped });
        } catch (err) {
            console.warn('Failed to read messages from MongoDB, falling back to Postgres:', err);
        }
    }

    const messages = await prisma.message.findMany({
        where: { sessionId },
        include: { user: { select: { id: true, email: true, name: true, avatar: true } } },
        orderBy: { createdAt: 'asc' },
        take: 500
    });

    // Convert to plain objects to avoid BigInt serialization issues
    const serializable = messages.map((m: any) => ({
        id: String(m.id),
        sessionId: String(m.sessionId),
        userId: String(m.userId),
        content: m.content,
        type: m.type,
        meta: m.meta,
        createdAt: m.createdAt?.toISOString ? m.createdAt.toISOString() : m.createdAt,
        user: m.user ? {
            id: String(m.user.id),
            email: m.user.email,
            name: m.user.name,
            avatar: m.user.avatar
        } : null
    }));

    res.json({ messages: serializable });
}));

export default router;
