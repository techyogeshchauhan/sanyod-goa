import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

process.env.NODE_ENV = 'test';
// Uploaded files go to a throwaway folder, never the real storage.
process.env.STORAGE_DIR = mkdtempSync(path.join(tmpdir(), 'sanyod-test-storage-'));
process.env.LEGACY_SITE_DIR = '';
// The channel is read from a recorded answer (tests/channel.ts), never from YouTube.
process.env.YOUTUBE_API_KEY = 'test-key';
process.env.YOUTUBE_CHANNEL_ID = '';
// Never send real email from tests, whatever .env says: mail goes to the in-memory outbox.
process.env.SMTP_HOST = '';
