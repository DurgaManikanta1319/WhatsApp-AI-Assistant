import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { basicAuthMiddleware } from './middleware/basic-auth.js';
import { apiRouter } from './routes/api.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(__dirname, '../../client/dist');

export function createApp() {
  const app = express();
  const hasClientBuild = fs.existsSync(path.join(clientDist, 'index.html'));

  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGIN, credentials: true }));
  app.use(express.json({ limit: '1mb' }));
  app.use(morgan('combined', { stream: { write: (message) => logger.info(message.trim()) } }));
  if (hasClientBuild) {
    app.use(express.static(clientDist));
  }

  app.use('/api', rateLimit({
    windowMs: 60_000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false
  }));

  app.get('/', (_req, res) => {
    res.json({
      name: 'Personal WhatsApp AI Assistant',
      dashboard: env.CLIENT_ORIGIN,
      health: '/api/health'
    });
  });

  app.use('/api', basicAuthMiddleware, apiRouter);

  if (hasClientBuild) {
    app.get('*', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((error, _req, res, _next) => {
    logger.error('Unhandled request error', { error: error.message, stack: error.stack });
    res.status(error.status || 500).json({ error: error.message || 'Internal server error' });
  });

  return app;
}
