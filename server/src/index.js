import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { connectDatabase } from './db/mongoose.js';
import { createSocketServer } from './socket.js';
import { createWhatsAppService } from './services/whatsapp.service.js';

async function bootstrap() {
  await connectDatabase();

  const app = createApp();
  const server = http.createServer(app);
  const io = createSocketServer(server);

  const whatsapp = createWhatsAppService(io);
  app.locals.whatsapp = whatsapp;
  app.locals.io = io;

  server.listen(env.PORT, () => {
    logger.info(`Server listening on http://localhost:${env.PORT}`);
  });

  whatsapp.initialize();

  const shutdown = async (signal) => {
    logger.info(`${signal} received. Closing server...`);
    await whatsapp.destroy();
    server.close(() => process.exit(0));
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((error) => {
  logger.error('Fatal startup error', { error: error.message, stack: error.stack });
  process.exit(1);
});
