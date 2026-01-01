import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '@conductor/database';
import asyncHandler from 'express-async-handler';
import { authenticate, AuthRequest } from '../middleware/auth.js';

const router = Router();

// All routes require authentication
router.use(authenticate);

// ============================================
// VALIDATION SCHEMAS
// ============================================

const createWorkspaceSchema = z.object({
    name: z.string().min(1),
    slug: z.string().regex(/^[a-z0-9-]+$/)
});

// ============================================
// ROUTES
// ============================================

/**
 * GET /api/v1/workspaces
 * Get all workspaces for current user
 */
router.get('/', asyncHandler(async (req: AuthRequest, res) => {
    const workspaces = await prisma.workspace.findMany({
        where: {
            members: {
                some: {
                    userId: req.user!.id
                }
            }
        },
        include: {
            members: {
                include: {
                    user: {
                        select: {
                            id: true,
                            email: true,
                            name: true
                        }
                    }
                }
            },
            _count: {
                select: {
                    liveSessions: true,
                    documents: true
                }
            }
        }
    });

    res.json({ workspaces });
}));

/**
 * POST /api/v1/workspaces
 * Create a new workspace
 */
router.post('/', asyncHandler(async (req: AuthRequest, res) => {
    const { name, slug } = createWorkspaceSchema.parse(req.body);

    // Check if slug is already taken
    const existing = await prisma.workspace.findUnique({
        where: { slug }
    });

    if (existing) {
        return res.status(400).json({ error: 'Slug already taken' });
    }

    // Create workspace and add creator as admin
    const workspace = await prisma.workspace.create({
        data: {
            name,
            slug,
            ownerId: req.user!.id,
            members: {
                create: {
                    userId: req.user!.id,
                    role: 'admin'
                }
            }
        },
        include: {
            members: {
                include: {
                    user: {
                        select: {
                            id: true,
                            email: true,
                            name: true
                        }
                    }
                }
            }
        }
    });

    res.status(201).json({ workspace });
}));

/**
 * POST /api/v1/workspaces/:workspaceId/members
 * Invite/add a member to a workspace
 */
router.post('/:workspaceId/members', asyncHandler(async (req: AuthRequest, res) => {
    const { workspaceId } = req.params;

    const bodySchema = z.object({
        email: z.string().email(),
        role: z.string().optional()
    });

    const { email, role } = bodySchema.parse(req.body);

    // Ensure caller is an admin in the workspace
    const callerId = req.user!.id;

    const callerMembership = await prisma.workspaceMember.findFirst({
        where: { workspaceId, userId: callerId }
    });

    if (!callerMembership || callerMembership.role !== 'admin') {
        return res.status(403).json({ error: 'Only workspace admins can invite members' });
    }

    // Find the user by email
    const user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
        return res.status(404).json({ error: 'User not found. Invite flow for external users not implemented.' });
    }

    // Check if already a member
    const existing = await prisma.workspaceMember.findFirst({
        where: { workspaceId, userId: user.id }
    });

    if (existing) {
        return res.status(400).json({ error: 'User is already a member of this workspace' });
    }

    const member = await prisma.workspaceMember.create({
        data: {
            workspaceId,
            userId: user.id,
            role: role || 'member'
        },
        include: {
            user: {
                select: { id: true, email: true, name: true }
            }
        }
    });

    res.status(201).json({ member });
}));

/**
 * GET /api/v1/workspaces/:workspaceId
 * Get workspace details
 */
router.get('/:workspaceId', asyncHandler(async (req: AuthRequest, res) => {
    const { workspaceId } = req.params;

    const workspace = await prisma.workspace.findFirst({
        where: {
            id: workspaceId,
            members: {
                some: {
                    userId: req.user!.id
                }
            }
        },
        include: {
            members: {
                include: {
                    user: {
                        select: {
                            id: true,
                            email: true,
                            name: true,
                            avatar: true
                        }
                    }
                }
            },
            documents: true,
            liveSessions: {
                where: {
                    endedAt: null
                }
            }
        }
    });

    if (!workspace) {
        return res.status(404).json({ error: 'Workspace not found' });
    }

    res.json({ workspace });
}));

export default router;
