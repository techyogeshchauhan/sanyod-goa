/**
 * Reads the YouTube channel now and adds new videos, which then wait in the admin panel. The API does the
 * same by itself every six hours. Needs YOUTUBE_API_KEY.
 * Usage: npm run videos:sync
 */
import { connectDb, disconnectDb } from '../config/db';
import { env } from '../config/env';
import { syncChannel } from '../services/youtube/sync';

async function main() {
  await connectDb(env.MONGODB_URI);
  const { added, lost, total } = await syncChannel();
  // eslint-disable-next-line no-console
  console.log(`${total} videos. New: ${added}. No longer available on YouTube: ${lost}.`);
}

main()
  .catch((err: Error) => {
    // eslint-disable-next-line no-console
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => disconnectDb());
