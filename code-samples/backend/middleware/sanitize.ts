// Demonstrates: stripping MongoDB operator keys and dotted paths from body, query and params (NoSQL injection guard).
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

import { Request, Response, NextFunction } from 'express';

/**
 * Recursively strip keys that begin with '$' or contain '.' from an object.
 * This prevents MongoDB operator injection (e.g. { "$ne": null }) and
 * dotted-path injection through user-supplied JSON.
 */
const sanitize = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(sanitize);
  }

  if (value !== null && typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      clean[key] = sanitize(val);
    }
    return clean;
  }

  return value;
};

/**
 * Sanitize req.body, req.query, and req.params against NoSQL operator injection.
 * Mutates body in place; query/params are redefined since they may be getters.
 */
export const sanitizeInput = (req: Request, res: Response, next: NextFunction) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitize(req.body);
  }

  if (req.query && typeof req.query === 'object') {
    Object.defineProperty(req, 'query', {
      value: sanitize(req.query),
      writable: true,
    });
  }

  if (req.params && typeof req.params === 'object') {
    Object.defineProperty(req, 'params', {
      value: sanitize(req.params),
      writable: true,
    });
  }

  next();
};
