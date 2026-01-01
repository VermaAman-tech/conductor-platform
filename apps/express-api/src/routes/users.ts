import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@conductor/database';
import asyncHandler from 'express-async-handler';
import { authenticate, AuthRequest } from '../middleware/auth.js';

const router = Router();

// All routes require authentication
router.use(authenticate);

/**
 * GET /api/v1/users?query=...
 * Search users by email or name (simple, limited)
 */
router.get('/', asyncHandler(async (req: AuthRequest, res) => {
    const query = String(req.query.query || '').trim();

    if (!query) {
        return res.json({ users: [] });
    }

    // basic search across email and name
    const users = await prisma.user.findMany({
        where: {
            OR: [
                { email: { contains: query, mode: 'insensitive' } },
                { name: { contains: query, mode: 'insensitive' } }
            ]
        },
        select: { id: true, email: true, name: true },
        take: 10
    });

    res.json({ users });
}));

export default router;
