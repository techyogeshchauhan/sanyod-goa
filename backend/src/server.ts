import { createApp } from './app';
import { connectDb, disconnectDb } from './config/db';
import { closeSessionStores } from './config/session';
import { env, listenHost } from './config/env';
import { finishSendingMail } from './services/email/mailer';
import { logger } from './utils/logger';

async function main() {
  await connectDb(env.MONGODB_URI);
  const app = createApp({ mongoUri: env.MONGODB_URI });
  const ready = () => logger.info(`API listening on http://localhost:${env.PORT}${listenHost ? ` (${listenHost} only)` : ''}`);
  const server = listenHost ? app.listen(env.PORT, listenHost, ready) : app.listen(env.PORT, ready);

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    server.close(() => {
      finishSendingMail()
        .then(() => Promise.all([closeSessionStores(), disconnectDb()]))
        .catch((err) => logger.error({ err }, 'Error while disconnecting MongoDB'))
        .finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start the API');
  process.exit(1);
});
