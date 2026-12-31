import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { expect, it } from 'vitest';
import { RichText } from '@/components/common/RichText';

const html = (text: string) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <RichText text={text} />
    </MemoryRouter>,
  );

it('turns the simple formatting into headings, lists, quotes and paragraphs', () => {
  expect(html('First line\r\nsecond line\n\nNew paragraph')).toBe('<p>First line<br/>second line</p><p>New paragraph</p>');
  expect(html('## योग\nText')).toBe('<h2 class="h3">योग</h2><p>Text</p>');
  expect(html('- one\n- two\n\n1. a\n2. b')).toBe('<ul><li>one</li><li>two</li></ul><ol><li>a</li><li>b</li></ol>');
  expect(html('> See a doctor')).toBe('<blockquote>See a doctor</blockquote>');
  expect(html('')).toBe('');
});

it('formats inside a line', () => {
  expect(html('**bold** and *italic*')).toBe('<p><strong>bold</strong> and <em>italic</em></p>');
  expect(html('[course](/courses/x)')).toBe('<p><a href="/courses/x" data-discover="true">course</a></p>');
  expect(html('[site](https://example.com)')).toBe('<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">site</a></p>');
  expect(html('2 * 3 * 4')).toBe('<p>2 * 3 * 4</p>');
});

it('never lets typed code or unsafe links through', () => {
  expect(html('<script>alert(1)</script>')).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
  expect(html('[x](javascript:alert(1))')).not.toContain('<a');
  expect(html('[x](//evil.example)')).not.toContain('<a');
});
