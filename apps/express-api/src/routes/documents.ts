import { Router } from 'express';
import { prisma } from '@conductor/database';
import asyncHandler from 'express-async-handler';
import { authenticate, AuthRequest } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

/**
 * GET /api/v1/documents
 * Get documents for a workspace
 */
router.get('/', asyncHandler(async (req: AuthRequest, res) => {
    const { workspaceId } = req.query;

    const documents = await prisma.document.findMany({
        where: {
            workspaceId: workspaceId as string
        },
        orderBy: {
            updatedAt: 'desc'
        }
    });

    res.json({ documents });
}));

/**
 * POST /api/v1/documents
 * Create a new document
 */
router.post('/', asyncHandler(async (req: AuthRequest, res) => {
    const { workspaceId, title, content, type } = req.body;

    const document = await prisma.document.create({
        data: {
            workspaceId,
            title,
            content,
            type: type || 'doc'
        }
    });

    res.status(201).json({ document });
}));

/**
 * GET /api/v1/documents/:id
 * Get a specific document
 */
router.get('/:id', asyncHandler(async (req: AuthRequest, res) => {
    const document = await prisma.document.findUnique({
        where: { id: req.params.id }
    });

    if (!document) {
        return res.status(404).json({ error: 'Document not found' });
    }

    res.json({ document });
}));

/**
 * PATCH /api/v1/documents/:id
 * Update a document
 */
router.patch('/:id', asyncHandler(async (req: AuthRequest, res) => {
    const { title, content } = req.body;

    const document = await prisma.document.update({
        where: { id: req.params.id },
        data: {
            ...(title && { title }),
            ...(content !== undefined && { content }),
            version: { increment: 1 }
        }
    });

    res.json({ document });
}));

export default router;
