// Demonstrates: app bootstrap: Helmet with a strict CSP, CORS locked to one origin (a wildcard is refused in production),
// sanitizer, rate limits, health route, 404 and error handler, and fail-fast startup.
// Copied from the production source with only this header added. Not runnable on its own: the models, config and services around it are private.

import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import config from './config/index.js';
import { connectDatabase } from './config/database.js';
import { configureCloudinary } from './config/cloudinary.js';
import { configureBrevo } from './config/brevo.js';
import { errorHandler } from './middleware/errorHandler.js';
import { sanitizeInput } from './middleware/sanitize.js';
import { generalLimiter, authLimiter } from './middleware/rateLimiter.js';
import routes from './routes/index.js';

const app: Application = express();

// Trust the first proxy hop so express-rate-limit and secure cookies work
// correctly behind a reverse proxy / load balancer.
app.set('trust proxy', 1);

// Security headers with an explicit, conservative Content Security Policy.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'https:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
      },
    },
    crossOriginResourcePolicy: { policy: 'same-site' },
  })
);

// Reject wildcard CORS in production; allow explicit origin with credentials.
if (config.env === 'production' && (config.cors.origin === '*' || !config.cors.origin)) {
  throw new Error('CLIENT_ORIGIN must be an explicit origin in production (no wildcard)');
}

app.use(
  cors({
    origin: config.cors.origin,
    credentials: true,
  })
);

// Body and cookie parsing.
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());

// Strip NoSQL operator keys ($, dotted paths) from all incoming input.
app.use(sanitizeInput);

// Compression.
app.use(compression());

// Logging (development only).
if (config.env === 'development') {
  app.use(morgan('dev'));
}

// Rate limiting: strict on auth endpoints, general on everything else.
app.use('/api/v1/auth', authLimiter);
app.use('/api', generalLimiter);

// Routes.
app.use('/api/v1', routes);

// Root route.
app.get('/', (req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: 'Welcome to Gramer Bazar API',
    version: '1.0.0',
    docs: '/api/v1/health',
  });
});

// 404 handler.
app.use((req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: 'Route not found',
  });
});

// Error handler.
app.use(errorHandler);

const PORT = config.port;

const startServer = async () => {
  try {
    await connectDatabase();

    configureCloudinary();
    configureBrevo();

    app.listen(PORT, () => {
      console.log(`Gramer Bazar API running in ${config.env} mode on port ${PORT}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

process.on('unhandledRejection', (err: Error) => {
  console.error('Unhandled Promise Rejection:', err);
  process.exit(1);
});

process.on('uncaughtException', (err: Error) => {
  console.error('Uncaught Exception:', err);
  process.exit(1);
});

startServer();
