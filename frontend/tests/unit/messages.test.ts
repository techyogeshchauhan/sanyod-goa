import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { SHIPPING_STATES } from '@shared/constants';
import { messages } from '@/i18n/hi';
import { say, setMessages } from '@/i18n/messages';

const SRC = join(process.cwd(), '../backend/src');
const read = (path: string) => readFileSync(join(SRC, path), 'utf8');
/** Public API code: every module and service a customer's request can reach. */
const files = ['modules', 'services', 'middleware', 'utils'].flatMap((dir) =>
  (readdirSync(join(SRC, dir), { recursive: true }) as string[])
    .map((f) => `${dir}/${f.replace(/\\/g, '/')}`)
    .filter((f) => f.endsWith('.ts') && !/modules\/(admin|legacy)\/|services\/email\//.test(f)),
);

/** Only an admin can see these. */
const ADMIN_ONLY = new Set([
  'Super admin access required',
  'Another active purchase already exists for this item.',
  'Approve the payment for this order before processing or shipping it.',
  'Finish the open payments, orders and bookings of this person first.',
  'Nothing is stored under this email address.',
  'The videos could not be saved.',
]);

beforeAll(() => setMessages(messages));
afterAll(() => setMessages({}));

it('has Hindi for every error and confirmation of the public API', () => {
  const texts = new Set<string>();
  for (const f of files) {
    const code = read(f);
    // Errors by helper or class, answers with a message, and defaults such as (message = 'Not found').
    for (const m of code.matchAll(/(?:AppError\(\d+, '\w+', |notFound\(|badRequest\(|forbidden\(|conflict\(\s*'\w+',\s*|message(?:: | = ))'([A-Z][^'\n]*)'/g)) texts.add(m[1]!);
    // One of two: x ? 'This.' : 'That.'
    for (const m of code.matchAll(/[?:] '([A-Z][^'\n]*[.!])'/g)) texts.add(m[1]!);
  }
  expect(texts.size).toBeGreaterThan(30);
  expect([...texts].filter((t) => !ADMIN_ONLY.has(t) && say(t) === t)).toEqual([]);
});

it('has Hindi for every form check', () => {
  const constants = { PASSWORD_MIN_LENGTH: '6' };
  const texts = new Set<string>();
  for (const f of ['auth', 'forms', 'purchases']) {
    const code = read(`shared/schemas/${f}.ts`);
    for (const m of code.matchAll(/(?:error: |message: |, )(?:'([A-Z][^'\n]+)'|`([A-Z][^`\n]+)`)/g)) {
      const text = m[1] ?? m[2]!.replace(/\$\{(\w+)\}/g, (_, name: string) => constants[name as keyof typeof constants] ?? '?');
      if (!/Username/.test(text)) texts.add(text);
    }
    for (const [, label, min] of code.matchAll(/trimmed\('([^']+)', (\d+)/g)) {
      for (const t of [`${label} is required`, `${label} must be at least ${min} characters`, `${label} is too long`]) texts.add(t);
    }
  }
  expect(texts.size).toBeGreaterThan(40);
  expect([...texts].filter((t) => say(t) === t)).toEqual([]);
});

it('has Hindi for every state in the delivery address', () => {
  expect(SHIPPING_STATES.filter((s) => say(s) === s)).toEqual([]);
});

it('keeps the numbers of a message and leaves unknown texts alone', () => {
  expect(say('File is too large (max 5 MB)')).toBe('फ़ाइल बहुत बड़ी है (अधिकतम 5 MB)');
  expect(say('Please enter a valid age (1-120)')).toBe('कृपया सही आयु लिखें (1-120)');
  expect(say('Something new')).toBe('Something new');
});
