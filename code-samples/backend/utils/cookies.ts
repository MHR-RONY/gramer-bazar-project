// Demonstrates: the refresh token as an httpOnly, SameSite=strict cookie, set and cleared with matching options.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

import { Response } from 'express';
import config from '../config/index.js';
import { refreshCookieMaxAgeMs } from './jwt.js';

export const REFRESH_COOKIE_NAME = 'refreshToken';

const baseCookieOptions = () => ({
  httpOnly: true,
  secure: config.env === 'production',
  sameSite: 'strict' as const,
  // Scoped to /api so the browser sends it on the refresh/logout calls.
  // The frontend always sees /api/... paths (a proxy rewrites to /api/v1
  // server-side), so a narrower /api/v1/auth scope would never match.
  path: '/api',
});

/**
 * Set the refresh token as an httpOnly cookie. The token is never exposed to
 * client-side JavaScript and is scoped to the auth path only.
 */
export const setRefreshCookie = (res: Response, token: string): void => {
  res.cookie(REFRESH_COOKIE_NAME, token, {
    ...baseCookieOptions(),
    maxAge: refreshCookieMaxAgeMs(),
  });
};

/**
 * Clear the refresh token cookie. Options must match those used when setting it.
 */
export const clearRefreshCookie = (res: Response): void => {
  res.clearCookie(REFRESH_COOKIE_NAME, baseCookieOptions());
};
