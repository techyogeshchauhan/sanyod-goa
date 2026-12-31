import { expect, test as base, type Page } from '@playwright/test';

/**
 * Fonts, pictures and videos from other sites get 3 seconds, then an empty answer: a slow connection must
 * not hold up a test. `test` below does this for its page; pages a test opens itself need the call.
 * Not page.route(): that turns off the browser cache for the site's own files too, and tests take far longer.
 */
export async function limitOutsideRequests(page: Page) {
  const browser = await page.context().newCDPSession(page);
  browser.on('Fetch.requestPaused', async ({ requestId, request, resourceType }) => {
    const answer = await fetch(request.url, { headers: request.headers, signal: AbortSignal.timeout(3_000) })
      .then(async (r) => ({ status: r.status, type: r.headers.get('content-type') ?? '', body: Buffer.from(await r.arrayBuffer()) }))
      .catch(() => ({ status: 200, type: resourceType === 'Stylesheet' ? 'text/css' : 'text/plain', body: Buffer.alloc(0) }));
    await browser
      .send('Fetch.fulfillRequest', {
        requestId,
        responseCode: answer.status,
        responseHeaders: [{ name: 'content-type', value: answer.type }, { name: 'access-control-allow-origin', value: '*' }],
        body: answer.body.toString('base64'),
      })
      .catch(() => {}); // the page is closed by now
  });
  await browser.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
}

export const test = base.extend({
  page: async ({ page }, use) => {
    await limitOutsideRequests(page);
    await use(page);
  },
});

export const uniqueEmail = (name = 'user') => `e2e-${name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
/** The home page in either language: "/" or "/en". */
export const HOME = /\/(en)?$/;
export const PASSWORD = 'secret123';

export async function register(page: Page, email: string, name: string) {
  await page.goto('/en/register');
  await page.fill('#name', name);
  await page.fill('#email', email);
  await page.fill('#password', PASSWORD);
  await page.click('button:has-text("Register")');
  // Registration does not sign in (SEC-04): it answers the same for new and existing addresses.
  await expect(page.locator('.register-card .alert-success')).toContainText('If this address was available');
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.fill('#email', email);
  await page.fill('#password', password);
  await page.click('button:has-text("Login")');
}

/** Registers a new customer and signs in; ends on the home page, or on `back` if a login was asked for there. */
export async function newCustomer(page: Page, name = 'E2E Buyer', back = HOME) {
  const email = uniqueEmail('buyer');
  await register(page, email, name);
  await page.click('.alert-success a:has-text("Sign in")');
  await login(page, email);
  await expect(page).toHaveURL(back);
  return email;
}

/** Opens the account menu, first opening the collapsed main menu on a phone. */
export async function openAccountMenu(page: Page) {
  const toggler = page.locator('.navbar-toggler');
  if (await toggler.isVisible()) {
    await toggler.click();
    await expect(page.locator('#navbarCollapse')).toHaveClass(/show/);
  }
  await page.locator('.user-chip').click();
}

export async function logout(page: Page) {
  await openAccountMenu(page);
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page).toHaveURL(/\/login$/);
}
