import { existsSync } from 'node:fs';
import path from 'node:path';
import { createApp } from './app';
import { connectDb, disconnectDb } from './config/db';
import { closeSessionStores } from './config/session';
import { env, listenHost, siteDir } from './config/env';
import { checkMailServer, finishSendingMail } from './services/email/mailer';
import { startChannelSync } from './services/youtube/sync';
import { logger } from './utils/logger';

async function main() {
  await connectDb(env.MONGODB_URI);
  const siteIsBuilt = siteDir !== undefined && existsSync(path.join(siteDir, 'index.html'));
  if (siteDir && !siteIsBuilt) logger.warn({ siteDir }, 'The website is not built (npm run build in frontend/), so only the API is served');
  const app = createApp({ mongoUri: env.MONGODB_URI, siteDir: siteIsBuilt ? siteDir : undefined });
  const ready = () => logger.info(`API listening on http://localhost:${env.PORT}${listenHost ? ` (${listenHost} only)` : ''}`);
  const server = listenHost ? app.listen(env.PORT, listenHost, ready) : app.listen(env.PORT, ready);
  void checkMailServer();
  const stopChannelSync = startChannelSync();

  const shutdown = (signal: string) => {
    logger.info({ signal }, 'Shutting down');
    stopChannelSync();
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
