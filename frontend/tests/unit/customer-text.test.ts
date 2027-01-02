import Swal from 'sweetalert2';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { confirmAction, toast } from '@/admin/ui';

/** Text typed by customers must appear as text, never run as part of the page. */
const CODE = '<img src=x onerror="alert(1)">';

// jsdom has no matchMedia, which SweetAlert2 asks for the colour scheme.
beforeAll(() => vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined })));
afterEach(() => Swal.close());

it('admin messages and questions show it as text', () => {
  // jsdom does not turn innerText into page text, but keeps the value.
  const title = () => document.querySelector<HTMLElement>('.swal2-title');
  toast(`Already accepted for the programme booking of ${CODE}.`, 'error');
  expect(title()?.querySelector('img')).toBeNull();
  expect(title()?.innerText).toContain(CODE);
  void confirmAction(`Delete ${CODE}?`, 'Really?');
  expect(title()?.querySelector('img')).toBeNull();
  expect(title()?.innerText).toContain(CODE);
});
