import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';

// Extend Express Request type
export interface AuthRequest extends Request {
    user?: {
        id: string;
        email: string;
    };
}

/**
 * Middleware to authenticate JWT tokens
 */
export const authenticate = (
    req: AuthRequest,
    res: Response,
    next: NextFunction
) => {
    try {
        // Get token from Authorization header
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }

        const token = authHeader.split(' ')[1];

        // Verify token
        const secret = process.env.JWT_SECRET;

        if (!secret) {
            return res.status(500).json({ error: 'Server misconfiguration: JWT_SECRET not set' });
        }

        const decoded = jwt.verify(token, secret) as any;

        // Attach user info to request
        req.user = {
            id: decoded.userId,
            email: decoded.email
        };

        next();
    } catch (error) {
        if (error instanceof jwt.JsonWebTokenError) {
            return res.status(401).json({ error: 'Invalid token' });
        }
        if (error instanceof jwt.TokenExpiredError) {
            return res.status(401).json({ error: 'Token expired' });
        }

        return res.status(500).json({ error: 'Authentication failed' });
    }
};

/**
 * Middleware to check if user has specific role
 */
export const authorize = (...allowedRoles: string[]) => {
    return (req: AuthRequest, res: Response, next: NextFunction) => {
        // This would check against database or token claims
        // For now, just pass through
        next();
    };
};
