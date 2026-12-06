// Demonstrates: image upload validation by magic bytes (JPEG, PNG, WebP) in memory before anything reaches Cloudinary.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

import { Request, Response, NextFunction } from 'express';
import multer from 'multer';
import { ErrorResponse } from './errorHandler.js';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_FILES = 5;

// Multer keeps files in memory so we can inspect the bytes before they ever
// touch disk or Cloudinary. Extension/mimetype are never trusted.
const storage = multer.memoryStorage();

export const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_FILES,
  },
});

/**
 * Verify the leading bytes (magic number) of a buffer match an allowed image
 * type. Returns the detected type or null.
 */
const detectImageType = (buffer: Buffer): 'jpeg' | 'png' | 'webp' | null => {
  if (buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return 'png';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return 'webp';
  }

  return null;
};

/**
 * Middleware that validates every uploaded file's magic bytes. Reject the
 * whole request if any file is not a genuine jpeg/png/webp image.
 * Run AFTER the multer upload middleware.
 */
export const verifyImageMagicBytes = (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const files: Express.Multer.File[] = [];

  if (Array.isArray(req.files)) {
    files.push(...req.files);
  } else if (req.files && typeof req.files === 'object') {
    for (const group of Object.values(req.files)) {
      files.push(...(group as Express.Multer.File[]));
    }
  }

  if (req.file) {
    files.push(req.file);
  }

  for (const file of files) {
    const type = detectImageType(file.buffer);
    if (!type) {
      return next(
        new ErrorResponse(
          'Invalid file type. Only JPEG, PNG, and WebP images are allowed.',
          400
        )
      );
    }
  }

  next();
};
