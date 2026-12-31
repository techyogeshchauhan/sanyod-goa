import { expect, it } from 'vitest';
import en from '@/i18n/en';
import hi from '@/i18n/hi';
import { addressIn, resolveAddress } from '@/i18n/lang';

/** { "layout.nav.home": "Home", … } */
function flat(node: unknown, path = ''): Record<string, string> {
  if (typeof node === 'string') return { [path]: node };
  return Object.assign({}, ...Object.entries(node as object).map(([k, v]) => flat(v, path ? `${path}.${k}` : k))) as Record<string, string>;
}
const EN = flat(en);
const HI = flat(hi);

it('has every text in both languages', () => {
  // Plural endings differ between languages, so only the names before them are compared.
  const names = (t: Record<string, string>) => [...new Set(Object.keys(t).map((k) => k.replace(/_(zero|one|two|few|many|other)$/, '')))].sort();
  expect(names(HI)).toEqual(names(EN));
  for (const [k, v] of Object.entries({ ...EN, ...HI })) expect(v.trim(), k).not.toBe('');
});

it('uses the same {{values}} and <tags> in both languages', () => {
  const parts = (s: string) => [...new Set(s.match(/\{\{\w+\}\}|<\/?\w+>/g) ?? [])].sort();
  for (const k of Object.keys(HI)) if (EN[k]) expect(parts(HI[k]!), k).toEqual(parts(EN[k]));
});

it('finds the language of an address while English is the default', () => {
  const at = (path: string, chosen: 'hi' | 'en' | null = null) => resolveAddress(path, chosen, 'en');
  expect(at('/courses')).toEqual({ lang: 'en', basename: '/', path: '/courses' });
  expect(at('/hi/courses')).toEqual({ lang: 'hi', basename: '/hi', path: '/hi/courses', remember: 'hi' });
  expect(at('/hi')).toMatchObject({ lang: 'hi', path: '/hi' });
  // A visitor who chose Hindi opens a plain link in Hindi; a link with a language code wins over that.
  expect(at('/courses', 'hi')).toMatchObject({ lang: 'hi', basename: '/hi', path: '/hi/courses' });
  expect(at('/en/courses', 'hi')).toEqual({ lang: 'en', basename: '/', path: '/courses', remember: 'en' });
  expect(at('/history')).toMatchObject({ lang: 'en', path: '/history' });
});

it('keeps old links working after Hindi becomes the default', () => {
  const at = (path: string, chosen: 'hi' | 'en' | null = null) => resolveAddress(path, chosen, 'hi');
  expect(at('/courses')).toEqual({ lang: 'hi', basename: '/', path: '/courses' });
  expect(at('/hi/courses')).toMatchObject({ lang: 'hi', basename: '/', path: '/courses' });
  expect(at('/en/courses')).toMatchObject({ lang: 'en', basename: '/en', path: '/en/courses' });
  expect(addressIn('en', '/', 'hi')).toBe('/en');
});

it('keeps the admin panel in English at /admin', () => {
  expect(resolveAddress('/admin/books', 'hi', 'en')).toEqual({ lang: 'en', basename: '/', path: '/admin/books' });
  expect(resolveAddress('/hi/admin', null, 'en')).toEqual({ lang: 'en', basename: '/', path: '/admin' });
  expect(resolveAddress('/administration', 'hi', 'en').lang).toBe('hi');
});
