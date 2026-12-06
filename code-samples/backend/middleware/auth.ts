// Demonstrates: bearer token authentication that re-reads the user on each request (so a block applies at once) and role guards.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

import { Request, Response, NextFunction } from 'express';
import User, { IUser } from '../models/User.js';
import { ErrorResponse } from './errorHandler.js';
import { verifyAccessToken } from '../utils/jwt.js';

export interface AuthRequest extends Request {
  user?: IUser;
}

/**
 * Authenticate a request using a short-lived access token.
 * Token is read from the Bearer Authorization header (primary) or an
 * accessToken cookie (fallback). Refresh tokens are never accepted here.
 */
export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    let token: string | undefined;

    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies && typeof req.cookies.accessToken === 'string') {
      token = req.cookies.accessToken;
    }

    if (!token) {
      return next(new ErrorResponse('Invalid or expired authentication token', 401));
    }

    let decoded: { id: string; role: string };
    try {
      decoded = verifyAccessToken(token);
    } catch (error) {
      return next(new ErrorResponse('Invalid or expired authentication token', 401));
    }

    const user = await User.findById(decoded.id);

    if (!user) {
      return next(new ErrorResponse('Invalid or expired authentication token', 401));
    }

    if (user.isBlocked) {
      return next(new ErrorResponse('Your account has been suspended', 403));
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * Restrict a route to one or more roles. Does not reveal the user's actual role.
 */
export const requireRole = (...roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ErrorResponse('Insufficient permissions', 403));
    }
    next();
  };
};

// Backward-compatible aliases (older route files import these names).
export const protect = authenticate;
export const authorize = requireRole;
