// Demonstrates: three rate limits (general, auth, password reset) driven by configuration.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

import rateLimit from 'express-rate-limit';
import config from '../config/index.js';

const limitMessage = (message: string) => ({
  success: false,
  message,
});

/**
 * General API limiter: 100 requests / 15 min per IP (configurable).
 */
export const generalLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.maxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage('Too many requests from this IP, please try again later.'),
});

/**
 * Stricter limiter for auth endpoints: 10 requests / 15 min per IP.
 * Mitigates credential stuffing and brute force.
 */
export const authLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.authMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage('Too many authentication attempts, please try again later.'),
});

/**
 * Very strict limiter for password reset requests: 3 / 15 min per IP.
 * Prevents reset-email flooding of a target address.
 */
export const passwordResetLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
  message: limitMessage('Too many password reset requests, please try again later.'),
});
