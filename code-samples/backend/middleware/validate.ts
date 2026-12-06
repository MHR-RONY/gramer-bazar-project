// Demonstrates: one Zod validation middleware for body, query or params with per-field error messages.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

import { Request, Response, NextFunction } from 'express';
import { ZodTypeAny, ZodError } from 'zod';

type RequestPart = 'body' | 'query' | 'params';

/**
 * Validate a request part against a Zod schema. On success the parsed
 * (and coerced/stripped) value replaces the original. On failure a 400 is
 * returned in the standard API error format with per-field messages.
 */
export const validate = (schema: ZodTypeAny, part: RequestPart = 'body') => {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req[part]);

    if (!result.success) {
      const errors = (result.error as ZodError).issues.map((issue) => ({
        field: issue.path.join('.') || part,
        message: issue.message,
      }));

      res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors,
      });
      return;
    }

    // query and params are read-only getters in Express 5 but assignable in 4.
    if (part === 'body') {
      req.body = result.data;
    } else {
      Object.defineProperty(req, part, { value: result.data, writable: true });
    }

    next();
  };
};
