import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
    email: string;
  };
}

export const authenticateJWT = (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void => {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  const cookieToken = (req.cookies as Record<string, string> | undefined)?.igris_access_token;
  const token = bearerToken || cookieToken;

  if (!token) {
    res.status(401).json({ error: 'Authorization token is missing.' });
    return;
  }

  jwt.verify(token, env.JWT_SECRET, (err, user) => {
    if (err || !user || typeof user === 'string') {
      res.status(403).json({ error: 'Token is invalid or expired.' });
      return;
    }

    const payload = user as { id?: string; email?: string };
    if (!payload.id || !payload.email) {
      res.status(403).json({ error: 'Malformed token claims.' });
      return;
    }

    req.user = { id: payload.id, email: payload.email };
    next();
  });
};
