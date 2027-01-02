/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { limitOutsideRequests, newCustomer, PASSWORD, test } from './helpers';

// Admin panel through the real UI. Run against a throwaway database:
//   E2E_ADMIN_USER=<superadmin> E2E_ADMIN_PASSWORD=<pw> [E2E_PLAIN_USER=<admin> E2E_PLAIN_PASSWORD=<pw>]
//   npx playwright test admin --project=desktop
// It saves settings (test UPI IDs) and creates/deletes a book, so never point it at live data.

const ADMIN_USER = process.env.E2E_ADMIN_USER;
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD;
const PLAIN_USER = process.env.E2E_PLAIN_USER;
const PLAIN_PASSWORD = process.env.E2E_PLAIN_PASSWORD;

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test.skip(!ADMIN_USER || !ADMIN_PASSWORD, 'Set E2E_ADMIN_USER and E2E_ADMIN_PASSWORD');
test.skip(({ isMobile }) => isMobile, 'Desktop admin flows');
test.describe.configure({ mode: 'serial' });

/** Uncaught exceptions and console errors (the panel must not log any while working normally). */
function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console: ${m.text()}`);
  });
  return errors;
}

async function login(page: Page, username: string, password: string) {
  await page.goto('/admin/login');
  await page.fill('#username', username);
  await page.fill('#password', password);
  await page.click('button:has-text("Login")');
  await expect(page.locator('.admin-page-title h1')).toHaveText(/Dashboard/);
}

const heading = (page: Page) => page.locator('.admin-page-title h1');
const field = (page: Page, label: string) => page.locator(`.modal label:has-text("${label}") + input`).first();

const ROUTES: [string, RegExp][] = [
  ['/admin', /Dashboard/],
  ['/admin/payments', /Payments/],
  ['/admin/orders', /Book Orders/],
  ['/admin/books', /Books/],
  ['/admin/courses', /Courses/],
  ['/admin/doctors', /Doctors/],
  ['/admin/topics', /Darshan & Health topics/],
  ['/admin/articles', /Articles/],
  ['/admin/events', /Programmes/],
  ['/admin/consultations', /Consultation Requests/],
  ['/admin/bookings', /Event Bookings/],
  ['/admin/announcement', /Announcement/],
  ['/admin/gallery', /Home page gallery/],
  ['/admin/users', /Users/],
  ['/admin/access', /Access to courses and books/],
  ['/admin/messages', /Messages/],
  ['/admin/newsletter', /Newsletter Subscribers/],
  ['/admin/settings', /Settings/],
  ['/admin/admins', /Admin Accounts/],
  ['/admin/personal-data', /Personal data/],
  ['/admin/activity', /Activity Log/],
  ['/admin/account', /My Password/],
];

test('every admin page loads without errors', async ({ page }) => {
  test.setTimeout(120_000); // opens every page of the panel
  const errors = watchErrors(page);
  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  for (const [path, title] of ROUTES) {
    await page.goto(path);
    await expect(heading(page), path).toHaveText(title);
    await expect(page.locator('.spinner-border')).toHaveCount(0, { timeout: 10_000 });
    await expect(page.locator('.alert-danger'), `${path} shows an error`).toHaveCount(0);
  }
  // Course lessons (reached from the course list).
  await page.goto('/admin/courses');
  await page.locator('table a:has-text("Lessons")').first().click();
  await expect(heading(page)).toHaveText(/Lessons: /);
  await expect(page.locator('table tbody tr').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('settings: a super admin saves payment details', async ({ page }) => {
  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  await page.goto('/admin/settings');
  const upi = page.getByLabel('UPI ID for courses and programmes');
  const books = page.getByLabel('UPI ID for books (PDF and hard copy)');
  const save = async () => {
    await page.click('button:has-text("Save settings")');
    // Every changed UPI ID has to be confirmed; on a repeat run nothing changes.
    const confirm = page.locator('.swal2-confirm:has-text("Yes, change it")');
    await expect(page.locator('.swal2-popup, .alert-danger li').first()).toBeVisible();
    while (await confirm.isVisible()) {
      await confirm.click();
      await page.waitForTimeout(400);
    }
  };
  await upi.fill('e2e-audit@upi');
  await books.fill('e2e-audit@upi');
  await expect(page.locator('label:has-text("Send new-order alerts to") + input')).toHaveAttribute('placeholder', 'empty = no email alerts');

  // A bad opening-hours row is reported (it has no inline slot).
  await page.click('button:has-text("Add row")');
  await save();
  await expect(page.locator('.alert-danger li').first()).toContainText('Opening hours, row');
  await page.locator('button:has-text("Remove")').last().click();

  await save();
  await expect(page.locator('.swal2-toast')).toContainText('Settings saved');
  await page.reload();
  await expect(upi).toHaveValue('e2e-audit@upi');
  await expect(books).toHaveValue('e2e-audit@upi');
});

test('books: create, clear an optional field, delete', async ({ page }) => {
  const errors = watchErrors(page);
  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  await page.goto('/admin/books');
  const title = `E2E Audit Book ${Date.now()}`;
  await page.click('button:has-text("Add Book")');
  await field(page, 'Title *').fill(title);
  await field(page, 'PDF price').fill('99');
  await field(page, 'Rating (0-5)').fill('9'); // out of range: shown under the field
  await page.locator('.modal label:has-text("Cover image") + div input[type=file]').setInputFiles({ name: 'c.png', mimeType: 'image/png', buffer: PNG });
  await page.locator('.modal button:has-text("Save")').click();
  await expect(page.locator('.modal .invalid-feedback')).toContainText('between 0 and 5');
  await field(page, 'Rating (0-5)').fill('4.5');
  await page.locator('.modal button:has-text("Save")').click();
  await expect(page.locator('.swal2-toast')).toContainText('Book added');

  await page.locator('input[type=search]').fill(title);
  const row = page.locator('tr', { hasText: title });
  await expect(row).toHaveCount(1);
  await row.locator('button:has-text("Edit")').click();
  await expect(field(page, 'Rating (0-5)')).toHaveValue('4.5');
  await field(page, 'Rating (0-5)').fill('');
  await page.locator('.modal button:has-text("Save")').click();
  await expect(page.locator('.swal2-toast')).toContainText('Book saved');
  await row.locator('button:has-text("Edit")').click();
  await expect(field(page, 'Rating (0-5)')).toHaveValue(''); // cleared, not kept
  await page.locator('.modal button:has-text("Cancel")').click();

  await row.locator('button[title=Delete]').click();
  await page.locator('.swal2-confirm').click();
  await expect(page.locator('.swal2-toast')).toContainText('Book deleted');
  await expect(row).toHaveCount(0);
  // The one 400 is the out-of-range rating above (the browser logs every failed request).
  expect(errors.filter((e) => !e.includes('status of 400'))).toEqual([]);
  expect(errors.filter((e) => e.includes('status of 400'))).toHaveLength(1);
});

test('programmes: a Hindi title shows on the Hindi site and English stays as it was', async ({ page }) => {
  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  await page.goto('/admin/events');
  const title = `E2E Camp ${Date.now()}`;
  await page.click('button:has-text("Add Programme")');
  await field(page, 'Title *').fill(title);
  await page.getByRole('tab', { name: 'हिन्दी' }).click();
  await expect(field(page, 'Title *')).toHaveAttribute('placeholder', title); // what visitors see until it is filled
  await field(page, 'Title *').fill(`शिविर ${title}`);
  await expect(page.locator('.lang-tabs .badge')).toHaveCount(0);
  await field(page, 'Price').fill('100');
  await page.locator('.modal button:has-text("Save")').click();
  await expect(page.locator('.swal2-toast')).toContainText('Programme saved');

  const row = page.locator('tr', { hasText: title });
  await row.locator('button:has-text("Edit")').click();
  await expect(field(page, 'Title *')).toHaveValue(title);
  await page.getByRole('tab', { name: 'हिन्दी' }).click();
  await expect(field(page, 'Title *')).toHaveValue(`शिविर ${title}`);
  await page.locator('.modal button:has-text("Cancel")').click();

  // Public: no login needed to look.
  await page.goto('/programs');
  await expect(page.locator('h3', { hasText: title })).toHaveText(title);
  await page.goto('/hi/programs');
  await expect(page.locator('h3', { hasText: title })).toHaveText(`शिविर ${title}`);

  await page.goto('/admin/events');
  await row.locator('button[title="Delete"]').click();
  await page.locator('.swal2-confirm').click();
  await expect(row).toHaveCount(0);
});

test('a free programme: booked in one step, and only the guest sees the joining link', async ({ page, browser }) => {
  const errors = watchErrors(page);
  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  await page.goto('/admin/events');
  const title = `E2E Free Talk ${Date.now()}`;
  const slug = title.toLowerCase().replace(/ /g, '-');
  const link = 'https://meet.example.com/e2e-room';
  const modal = page.locator('.modal');
  await page.click('button:has-text("Add Programme")');
  await field(page, 'Title *').fill(title);
  await modal.locator('select').first().selectOption('online');
  await modal.getByRole('textbox', { name: 'Full description' }).fill('## Plan\n\n- First **hour**');
  await field(page, 'Price').fill('0');
  await modal.getByLabel('Private joining link').fill('meet.example.com/e2e-room');
  await modal.getByRole('button', { name: 'Save' }).click();
  await expect(modal.locator('.invalid-feedback')).toHaveText('Enter a full link that starts with https://');
  await modal.getByLabel('Private joining link').fill(link);
  await modal.getByRole('button', { name: 'Save' }).click();
  const row = page.locator('tr', { hasText: title });
  await expect(row).toContainText('Free');

  const guest = await browser.newPage();
  await limitOutsideRequests(guest);
  await guest.goto(`/programs/${slug}`);
  await expect(guest.locator('.prose strong')).toHaveText('hour');
  await expect(guest.locator('#bookingForm')).toHaveCount(0);
  await guest.getByRole('link', { name: 'Log in to book' }).click();
  await guest.getByRole('link', { name: /Register|Sign up|Create/ }).first().click();
  // Signing up leads back to the programme.
  await newCustomer(guest, 'E2E Guest', new RegExp(`/programs/${slug}$`));
  await expect(guest.locator('#bookingForm')).toBeVisible();
  expect(await guest.content()).not.toContain(link);
  await expect(guest.locator('#transaction_id')).toHaveCount(0);
  for (const path of ['/terms', '/refunds']) await expect(guest.locator(`#bookingForm a[href$="${path}"]`)).toHaveAttribute('target', '_blank');
  await guest.fill('#user_phone', '9876543210');
  await guest.getByRole('button', { name: 'Book my free seat' }).click();
  await expect(guest.locator('.booking-status')).toContainText('Your seat is confirmed');
  await expect(guest.getByRole('link', { name: 'Join online' })).toHaveAttribute('href', link);
  await guest.goto('/hi/programs');
  await expect(guest.locator('.booking-row')).toContainText('पक्की');
  await expect(guest.locator('.booking-row a.btn')).toHaveAttribute('href', link);
  await guest.close();

  await page.goto('/admin/bookings');
  await expect(page.locator('tr', { hasText: title })).toContainText('Free');
  // A programme with bookings can't be deleted, so unpublish it.
  await page.goto('/admin/events');
  await row.locator('button:has-text("Edit")').click();
  await modal.getByLabel('Published (shown on the Programmes page)').uncheck();
  await modal.getByRole('button', { name: 'Save' }).click();
  await expect(row).toContainText('Draft');
  expect(errors.filter((e) => !e.includes('400'))).toEqual([]);
});

test('a book-based course: award, text and PDF lessons, and who can open them', async ({ page, browser }) => {
  test.slow(); // four forms, two visitors and a purchase
  const errors = watchErrors(page);
  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  const stamp = Date.now();
  const modal = page.locator('.modal');
  const save = () => modal.getByRole('button', { name: 'Save' }).click();
  const png = { name: 'c.png', mimeType: 'image/png', buffer: PNG };

  const book = `E2E Prize Book ${stamp}`;
  await page.goto('/admin/books');
  await page.click('button:has-text("Add Book")');
  await field(page, 'Title *').fill(book);
  await modal.getByRole('button', { name: 'Add award' }).click();
  await modal.getByLabel('Award 1, name in Hindi').fill('परीक्षा पुरस्कार');
  await modal.getByLabel('Award 1, name in English').fill('E2E Prize');
  await modal.getByLabel('Award 1, year').fill('2024');
  await modal.locator('label:has-text("Cover image") + div input[type=file]').setInputFiles(png);
  await save();
  await expect(modal).toHaveCount(0);

  const course = `E2E Book Course ${stamp}`;
  const slug = course.toLowerCase().replace(/ /g, '-');
  await page.goto('/admin/courses');
  await page.click('button:has-text("Add Course")');
  await field(page, 'Title *').fill(course);
  await field(page, 'Price').fill('100');
  await modal.getByLabel('Type of course').selectOption('book');
  await modal.getByLabel('Add a book').selectOption({ label: book });
  await modal.locator('label:has-text("Course image") + div input[type=file]').setInputFiles(png);
  await save();
  const row = page.locator('tr', { hasText: course });
  await expect(row).toContainText('Book-based course');

  await row.getByRole('link', { name: 'Lessons' }).click();
  await expect(heading(page)).toHaveText(`Lessons: ${course}`);
  await page.click('button:has-text("Add Lesson")');
  await modal.getByLabel('Title *').fill('Welcome text');
  await modal.getByLabel('Kind').selectOption('text');
  await save();
  await expect(modal.locator('.invalid-feedback')).toHaveText('Write the text of the lesson');
  await modal.getByRole('textbox', { name: 'Text of the lesson' }).fill('A **free** start');
  await modal.getByLabel(/^Free preview/).check();
  await save();
  await expect(page.locator('tr', { hasText: 'Welcome text' })).toContainText('Free');
  await page.click('button:has-text("Add Lesson")');
  await modal.getByLabel('Title *').fill('Workbook');
  await modal.getByLabel('Kind').selectOption('pdf');
  await modal.locator('input[type=file]').setInputFiles({ name: 'w.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
  await save();
  await expect(page.locator('tr', { hasText: 'Workbook' })).toContainText('PDF');

  const guest = await browser.newPage();
  await limitOutsideRequests(guest);
  const email = await newCustomer(guest, 'E2E Reader');
  await guest.goto('/courses?type=book');
  await expect(guest.locator('.segmented .active')).toHaveText('Book-based courses');
  await guest.locator('.subject-title a', { hasText: course }).click();
  await expect(guest.locator('#courseBooks')).toContainText(book);
  await expect(guest.locator('#courseBooks')).toContainText('E2E Prize · 2024');
  await guest.locator('main .card-flat .video-row', { hasText: 'Welcome text' }).click();
  const player = guest.locator('#playlistModal');
  await expect(player.locator('.lesson-text strong')).toHaveText('free');
  await player.locator('.video-row', { hasText: 'Workbook' }).click();
  await expect(guest.locator('.swal2-popup')).toContainText('Purchase Required!');
  await guest.locator('.swal2-cancel').click();

  // Access given by the admin opens the PDF, for this customer only.
  const { data } = (await (await page.request.get(`/api/admin/users?q=${encodeURIComponent(email)}`)).json()) as { data: { id: string }[] };
  const found = (await (await page.request.get(`/api/admin/courses?q=${encodeURIComponent(course)}`)).json()) as { data: { id: string }[] };
  const csrf = (await page.context().cookies()).find((c) => c.name === 'sanyod.csrf')?.value ?? '';
  const granted = await page.request.post('/api/admin/entitlements', { headers: { 'x-csrf-token': csrf }, data: { userId: data[0]?.id, itemType: 'course', itemId: found.data[0]?.id } });
  expect(granted.ok()).toBe(true);
  await guest.reload();
  await guest.getByRole('button', { name: 'Start Learning' }).click();
  await player.locator('.video-row', { hasText: 'Workbook' }).click();
  const url = (await player.getByRole('link', { name: 'Open the PDF' }).getAttribute('href')) as string;
  const pdf = await guest.request.get(url);
  expect([pdf.status(), (await pdf.body()).toString().slice(0, 5)]).toEqual([200, '%PDF-']);
  expect((await page.request.get(url)).status()).toBe(401); // the admin is not a customer
  await guest.goto(`/hi/courses/${slug}`);
  await expect(guest.locator('#courseBooks')).toContainText('परीक्षा पुरस्कार');
  await guest.close();

  // A course with a customer can't be deleted, so unpublish it; the book leaves the course with it.
  await page.goto('/admin/courses');
  await row.locator('button:has-text("Edit")').click();
  await modal.getByLabel('Published').uncheck();
  // Results of the personality test that suggest it. Only now: personality.spec.ts reads the published ones.
  await modal.getByRole('group', { name: 'Physical Test' }).getByLabel('Vata').check();
  await modal.getByRole('group', { name: 'Emotional Test' }).getByLabel('Tamas').check();
  await save();
  await expect(row).toContainText('Draft');
  await row.locator('button:has-text("Edit")').click();
  await expect(modal.getByRole('group', { name: /^(Physical|Emotional) Test$/ }).locator('input:checked')).toHaveCount(2);
  await modal.getByLabel('Vata').uncheck();
  await modal.getByLabel('Tamas').uncheck();
  await save();
  await expect(modal).toHaveCount(0);
  await row.locator('button:has-text("Edit")').click();
  await expect(modal.getByLabel('Vata')).not.toBeChecked();
  await modal.getByRole('button', { name: 'Cancel' }).click();
  await row.getByRole('link', { name: 'Lessons' }).click();
  await page.locator('tr', { hasText: 'Welcome text' }).getByRole('button', { name: 'Edit' }).click();
  await modal.getByLabel('Rajas').check();
  await save();
  await expect(page.locator('tr', { hasText: 'Welcome text' })).toContainText('Personality test: Rajas');
  await page.goto('/admin/books');
  await page.locator('input[type=search]').fill(book);
  await page.locator('tr', { hasText: book }).locator('button[title=Delete]').click();
  await page.locator('.swal2-confirm').click();
  await expect(page.locator('tr', { hasText: book })).toHaveCount(0);
  expect(errors.filter((e) => !/40[01]/.test(e))).toEqual([]);
});

test('teachings: a topic and its article reach the menu and the site in both languages', async ({ page }) => {
  const errors = watchErrors(page);
  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  const name = `E2E Topic ${Date.now()}`;
  const slug = name.toLowerCase().replace(/ /g, '-');
  await page.goto('/admin/topics');
  await page.click('button:has-text("Add Topic")');
  const modal = page.locator('.modal');
  await modal.getByLabel('Title *').fill(name);
  await modal.getByRole('tab', { name: 'हिन्दी' }).click();
  await modal.getByLabel('Title *').fill(`विषय ${name}`);
  await modal.getByLabel('Published').check();
  await modal.getByRole('button', { name: 'Save' }).click();
  const topicRow = page.locator('tr', { hasText: name });
  await expect(topicRow).toContainText('Published');

  await page.goto('/admin/articles');
  await page.click('button:has-text("Add Article")');
  await modal.getByLabel('Title *').fill('First teaching');
  await modal.getByRole('textbox', { name: 'Text', exact: true }).fill('## A heading\n\nSome **bold** words');
  await modal.getByRole('button', { name: 'Preview' }).click();
  await expect(modal.locator('.prose h2')).toHaveText('A heading');
  await modal.getByRole('button', { name: 'Save' }).click();
  await expect(modal.locator('.invalid-feedback')).toHaveText('Choose at least one topic');
  await modal.getByRole('checkbox', { name }).check();
  await modal.getByLabel('Published').check();
  await modal.getByRole('button', { name: 'Save' }).click();
  await expect(page.locator('tr', { hasText: name })).toContainText('First teaching');

  await page.goto('/');
  await page.locator('.navbar').getByRole('button', { name: 'Darshan' }).click();
  await page.locator('.dropdown-menu.show').getByRole('link', { name }).click();
  await expect(page).toHaveURL(new RegExp(`/darshan/${slug}$`));
  await page.getByRole('link', { name: 'First teaching' }).click();
  await expect(page.locator('main h1')).toHaveText('First teaching');
  await expect(page.locator('.prose strong')).toHaveText('bold');
  await expect(page).toHaveTitle('First teaching | SANYOD');
  await page.goto(`/hi/darshan/${slug}`);
  await expect(page.locator('main h1')).toHaveText(`विषय ${name}`);
  expect(errors.filter((e) => !e.includes('400'))).toEqual([]);

  for (const path of ['/admin/articles', '/admin/topics']) {
    await page.goto(path);
    const row = page.locator('tr', { hasText: name });
    await row.locator('button[title="Delete"]').click();
    await page.locator('.swal2-confirm').click();
    await expect(row).toHaveCount(0);
  }
});

test('messages: switching tabs clears the search', async ({ page }) => {
  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  await page.goto('/admin/messages');
  const searched = page.waitForResponse((r) => r.url().includes('/admin/messages') && r.url().includes('q=nothing-matches-this'));
  await page.locator('input[type=search]').fill('nothing-matches-this');
  await searched; // the search box applies its text after a short pause
  await expect(page.locator('td', { hasText: 'No messages.' })).toBeVisible();
  await page.click('button:has-text("Free consultation requests")');
  await expect(page.locator('input[type=search]')).toHaveValue('');
});

test('personal data: a customer asks for deletion and is gone', async ({ page, browser }) => {
  const customer = await browser.newPage();
  await limitOutsideRequests(customer);
  const email = await newCustomer(customer, 'E2E Forget Me');

  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  await page.goto('/admin/users');
  await page.locator('input[type=search]').fill(email);
  await page.locator('tr', { hasText: email }).getByRole('link', { name: 'Open' }).click();
  // From the customer's page straight to what would be deleted.
  await page.getByRole('link', { name: 'Delete data…' }).click();
  await expect(heading(page)).toHaveText('Personal data');
  await expect(page.locator('.lookup-result')).toContainText('E2E Forget Me');
  await page.locator('.lookup-result').getByRole('button', { name: 'Delete for good' }).click();
  await expect(page.locator('.swal2-popup')).toContainText(email);
  await page.locator('.swal2-confirm').click();
  await expect(page.locator('.swal2-toast')).toContainText('Data deleted');
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Look up' }).click();
  await expect(page.getByText('Nothing is stored under this email address.')).toBeVisible();

  // The open browser of the customer is logged out, and the password no longer works.
  await customer.goto('/en/my-books');
  await expect(customer).toHaveURL(/\/login$/);
  await customer.fill('#email', email);
  await customer.fill('#password', PASSWORD);
  await customer.click('button:has-text("Login")');
  await expect(customer.locator('.login-card .alert-danger')).toHaveText('Invalid email or password');
  await customer.close();
});

test('announcement: on every page in the visitor\'s language until it is closed or switched off', async ({ page, browser }) => {
  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  await page.goto('/admin/announcement');
  const text = `E2E camp ${Date.now()}`;
  const save = page.getByRole('button', { name: 'Save announcement' });
  const show = page.getByLabel('Show the message on the website');
  await page.getByRole('textbox', { name: 'Message' }).fill(text);
  await page.getByLabel('Text of the link').fill('Book your seat');
  await page.getByLabel('Link opens').fill('javascript:alert(1)');
  await page.getByRole('tab', { name: 'हिन्दी' }).click();
  await page.getByRole('textbox', { name: 'Message' }).fill(`शिविर ${text}`);
  await page.getByLabel('Text of the link').fill('सीट बुक करें');
  await show.check();
  await save.click();
  await expect(page.locator('.invalid-feedback')).toContainText('Enter a page of this site');
  await page.getByLabel('Link opens').fill('/programs');
  await save.click();
  await expect(page.locator('.announcement-state')).toContainText('Shown now');

  const guest = await browser.newPage();
  await limitOutsideRequests(guest);
  const notice = guest.locator('.site-notice');
  await guest.goto('/hi/books');
  await expect(notice).toContainText(`शिविर ${text}`);
  await notice.getByRole('link', { name: 'सीट बुक करें' }).click();
  await expect(guest).toHaveURL(/:\d+\/programs$/); // stays on the Hindi site
  await guest.goto('/en/books');
  await expect(notice).toContainText(text);
  await expect(notice).not.toContainText('शिविर');
  await notice.getByRole('link', { name: 'Book your seat' }).click();
  await expect(guest).toHaveURL(/\/en\/programs$/);
  await notice.getByRole('button', { name: 'Close this message' }).click();
  await expect(notice).toHaveCount(0);
  await guest.reload();
  await expect(guest.locator('main h1')).toBeVisible();
  await expect(notice).toHaveCount(0);
  await guest.close();

  await show.uncheck();
  await save.click();
  await expect(page.locator('.announcement-state')).toContainText('Not shown');
  const { data } = (await (await page.request.get('/api/settings/public')).json()) as { data: { announcement: unknown } };
  expect(data.announcement).toBeNull();
});

test('access: given, extended and removed again; search and download find the customer', async ({ page, browser }) => {
  const guest = await browser.newPage();
  await limitOutsideRequests(guest);
  const email = await newCustomer(guest, 'E2E Student');
  await guest.close();
  const errors = watchErrors(page);
  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  const modal = page.locator('.modal');

  // Ctrl K opens the search anywhere: first a page of the panel, then the customer.
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search the panel' }).fill('grant');
  await page.getByRole('option', { name: 'Course & PDF access' }).first().click();
  await expect(heading(page)).toHaveText('Access to courses and books');
  await page.getByRole('button', { name: 'Grant access' }).click();
  await modal.getByPlaceholder('Name or email').fill(email);
  await modal.getByRole('button', { name: email }).click();
  await modal.getByLabel('Item').selectOption({ index: 1 });
  await modal.getByRole('button', { name: 'Grant access' }).click();
  await expect(modal).toHaveCount(0);

  await page.getByPlaceholder('Customer, course or book').fill(email);
  const row = page.locator('tr', { hasText: email });
  await expect(row).toContainText('Given by an admin');
  await row.getByRole('button', { name: 'Change last day' }).click();
  await modal.getByLabel('No end date').check();
  await modal.getByRole('button', { name: 'Save last day' }).click();
  await expect(row).toContainText('No end date');
  await row.getByRole('button', { name: /^Remove/ }).click();
  await page.locator('.swal2-confirm').click();
  await expect(row).toHaveCount(0);

  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search the panel' }).fill(email);
  await page.getByRole('option', { name: email }).click();
  await expect(page).toHaveURL(/\/admin\/users\/[0-9a-f]{24}$/);

  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Download' }).click();
  const file = page.waitForEvent('download');
  await modal.getByRole('button', { name: 'Download file' }).click();
  const download = await file;
  expect(download.suggestedFilename()).toMatch(/^sanyod-users-.*\.csv$/);
  const lines = readFileSync(await download.path(), 'utf8').split('\r\n');
  expect(lines[0]).toBe('\uFEFFName,Email,Registered,Last login,Status');
  expect(lines.some((l) => l.startsWith(`E2E Student,${email},`))).toBe(true);
  expect(errors).toEqual([]);
});

test('a missing record shows an error instead of spinning', async ({ page }) => {
  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  await page.goto('/admin/users/000000000000000000000000');
  await expect(page.locator('.alert-danger')).toContainText('User not found');
  await expect(page.locator('.alert-danger button:has-text("Retry")')).toBeVisible();
});

test('an expired session returns to the login page, then back', async ({ page, context }) => {
  await login(page, ADMIN_USER as string, ADMIN_PASSWORD as string);
  await page.goto('/admin/users');
  await expect(heading(page)).toHaveText(/Users/);
  // The server forgets the session (expiry, revocation): drop the cookie. Every response renews it, so wait
  // for the running requests first.
  await page.waitForLoadState('networkidle');
  const cookies = await context.cookies();
  await context.clearCookies();
  await context.addCookies(cookies.filter((c) => c.name !== 'sanyod.admin.sid'));
  await page.locator('.admin-sidebar a:has-text("Books")').click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.fill('#username', ADMIN_USER as string);
  await page.fill('#password', ADMIN_PASSWORD as string);
  await page.click('button:has-text("Login")');
  await expect(page).toHaveURL(/\/admin\/books$/);
  await expect(heading(page)).toHaveText(/Books/);
});

test('a plain admin cannot reach settings or admin accounts', async ({ page }) => {
  test.skip(!PLAIN_USER || !PLAIN_PASSWORD, 'Set E2E_PLAIN_USER and E2E_PLAIN_PASSWORD');
  await login(page, PLAIN_USER as string, PLAIN_PASSWORD as string);
  await expect(page.locator('.admin-sidebar a:has-text("Settings")')).toHaveCount(0);
  await expect(page.locator('.admin-sidebar a:has-text("Admin Accounts")')).toHaveCount(0);
  await page.goto('/admin/settings');
  await expect(page.locator('.alert-warning')).toContainText('Only a super admin');
  await page.goto('/admin/admins');
  await expect(page.locator('.alert-warning')).toContainText('Only a super admin');
  await page.goto('/admin/personal-data');
  await expect(page.locator('.alert-warning')).toContainText('Only a super admin');
});
