import { expect, it } from 'vitest';
import { KEEP_YEARS } from '@shared/constants';
import { BUSINESS } from '@/config/business';

const TEXTS = import.meta.glob<string>('../../src/pages/legal/texts/*.md', { query: '?raw', import: 'default', eager: true });
const read = (doc: string, lang: string) => TEXTS[`../../src/pages/legal/texts/${doc}.${lang}.md`]!.replace(/\r\n/g, '\n');

/** What a text is made of, without its words: headings with their numbers, lists, links and {{details}}. */
const shape = (text: string) =>
  text
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => [/^(##+ (\d+\.)?|- |> )/.exec(l)?.[0] ?? 'text', ...(l.match(/\]\([^)]+\)|\{\{\w+\}\}/g) ?? []).sort()].join(' '));

it.each(['terms', 'privacy', 'refunds'])('%s says the same in both languages, point by point', (doc) => {
  expect(shape(read(doc, 'hi'))).toEqual(shape(read(doc, 'en')));
  for (const [, key] of read(doc, 'en').matchAll(/\{\{(\w+)\}\}/g)) expect(BUSINESS).toHaveProperty(key!);
  // Periods, deadlines and phone numbers must not differ either.
  const numbers = (lang: string) => (read(doc, lang).match(/\d+/g) ?? []).sort();
  expect(numbers('hi')).toEqual(numbers('en'));
});

it('names the periods after which the admin panel offers old records for deletion', () => {
  const text = read('privacy', 'en');
  expect(text).toContain(`**Consultation requests:** ${KEEP_YEARS.consultations} years.`);
  expect(text).toContain(`**Messages and guidance requests:** ${KEEP_YEARS.messages} year.`);
});
