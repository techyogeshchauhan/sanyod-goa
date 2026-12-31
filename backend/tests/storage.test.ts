import fs from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import type { Response } from 'express';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { PRIVATE_DIR, sendPrivateFile } from '../src/services/storage';

const SIZE = 30 * 1024 * 1024; // larger than the socket buffers, so an aborted download is cut off half-way
let server: http.Server;
let url: string;
/** One entry per request: how sendPrivateFile() ended. */
let results: Promise<string>[] = [];

/** Whether this process still has the file open. */
const isOpen = (file: string) => {
  // Windows refuses to rename a folder while a file in it is open; elsewhere /proc lists the open files.
  if (process.platform === 'win32') {
    const dir = path.dirname(file);
    try {
      fs.renameSync(dir, `${dir}-moved`);
      fs.renameSync(`${dir}-moved`, dir);
      return false;
    } catch {
      return true;
    }
  }
  if (!fs.existsSync('/proc/self/fd')) return false;
  return fs.readdirSync('/proc/self/fd').some((fd) => {
    try {
      return fs.readlinkSync(`/proc/self/fd/${fd}`) === fs.realpathSync(file);
    } catch {
      return false;
    }
  });
};

beforeAll(async () => {
  await mkdir(path.join(PRIVATE_DIR, 'storage-test'), { recursive: true });
  await writeFile(path.join(PRIVATE_DIR, 'storage-test/big.pdf'), Buffer.alloc(SIZE, 7));
  server = http.createServer((req, res) => {
    const key = decodeURIComponent(req.url!.slice(1));
    results.push(
      sendPrivateFile(res as Response, key).then(
        () => 'done',
        (err: Error) => {
          if (!res.headersSent) res.statusCode = 404;
          res.end();
          return err.message;
        },
      ),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});

afterEach(() => {
  results = [];
});

afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(path.join(PRIVATE_DIR, 'storage-test'), { recursive: true, force: true });
});

/** Starts a download and drops the connection after the first bytes, like a closed tab. */
const abortedDownload = () =>
  new Promise<void>((resolve, reject) => {
    const req = http.get(`${url}storage-test/big.pdf`, (res) => {
      res.once('data', () => {
        req.destroy();
        resolve();
      });
    });
    req.on('error', (err: NodeJS.ErrnoException) => (err.code === 'ECONNRESET' ? undefined : reject(err)));
  });

describe('sendPrivateFile', () => {
  it('sends the whole file', async () => {
    const res = await fetch(`${url}storage-test/big.pdf`);
    expect(res.headers.get('content-length')).toBe(String(SIZE));
    expect((await res.arrayBuffer()).byteLength).toBe(SIZE);
    expect(await Promise.all(results)).toEqual(['done']);
  });

  it('closes the file when the visitor cancels the download', async () => {
    await abortedDownload();
    // Cancelling is normal, not an error to log.
    expect(await Promise.race([results[0], new Promise((r) => setTimeout(r, 3000, 'still open after 3 s'))])).toBe('done');
    await vi.waitFor(() => expect(isOpen(path.join(PRIVATE_DIR, 'storage-test/big.pdf'))).toBe(false));
  });

  it('answers 404 for a missing file and for a key outside the private folder', async () => {
    expect((await fetch(`${url}storage-test/none.pdf`)).status).toBe(404);
    expect((await fetch(`${url}${encodeURIComponent('../public/x.png')}`)).status).toBe(404);
  });
});
