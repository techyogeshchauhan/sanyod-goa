import { createHash } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { isTest } from '../config/env';

const ROUNDS = isTest ? 4 : 12;

/**
 * bcryptjs works on the main thread, in slices of about 0.1 s per running call. One password at a
 * time keeps the rest of the site responsive while many people (or a password guesser) log in.
 */
let queue: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work);
  queue = result.catch(() => undefined);
  return result;
}

export function hashPassword(password: string): Promise<string> {
  return inTurn(() => bcrypt.hash(password, ROUNDS));
}

/** PHP's password_hash() produces $2y$ hashes, which are identical to $2b$. */
export function verifyBcrypt(password: string, hash: string): Promise<boolean> {
  return inTurn(() => bcrypt.compare(password, hash.replace(/^\$2y\$/, '$2b$')));
}

export function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}
