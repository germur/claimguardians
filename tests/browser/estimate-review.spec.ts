import { expect, test } from '@playwright/test';

const toolPath = '/resources/how-to-read-an-insurance-claim-estimate/';

test.beforeEach(async ({ page }) => {
  await page.route('https://**', route => route.abort());
  await page.goto(toolPath);
  await expect(page.locator('astro-island[component-url*="EstimateReview"]')).not.toHaveAttribute('ssr');
});

test('gives someone with only a payment notice an immediate next step on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('radio', { name: 'I have a payment or notice' }).check();
  await expect(page.getByRole('heading', { name: 'Ask for these two documents' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Draft request for your insurer' })).toHaveValue(/complete itemized repair estimate and the breakdown/);
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: async () => { throw new Error('Clipboard unavailable'); } },
  }));
  await page.getByRole('button', { name: 'Copy message' }).click();
  await expect(page.getByRole('textbox', { name: 'Draft request for your insurer' })).toBeFocused();
  await expect(page.getByRole('status')).toHaveText(/Message selected/);
  await expect(page.getByRole('link', { name: 'Call (305) 804-5489' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('carries the homeowner’s story into the existing form and keeps it out of telemetry', async ({ page }) => {
  const story = 'The payment was $6,500. The contractor wants to start Monday and quoted $12,500.';
  await page.getByRole('textbox', { name: /What are you trying to figure out/ }).fill(story);
  await page.getByRole('radio', { name: 'I have the insurer’s repair estimate' }).check();
  await expect(page.getByRole('heading', { name: 'Keep the estimates handy' })).toBeVisible();
  await page.getByRole('button', { name: 'Get help with my claim' }).click();
  await expect(page.getByRole('heading', { name: 'Request a free claim review' })).toBeFocused();
  await expect(page.getByLabel('Brief description (optional)')).toHaveValue(/quoted \$12,500.*\n\nDocuments on hand:/);
  const analytics = await page.evaluate(() => JSON.stringify((window as Window & { dataLayer?: unknown[] }).dataLayer ?? []));
  expect(analytics).toContain('estimate_review_opened');
  expect(analytics).not.toContain('quoted');
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).not.toContain('12,500');
  await page.getByLabel('Full name').fill('Preview Example');
  await page.getByLabel('Phone number').fill('2025550100');
  await page.getByLabel('Property state').selectOption('NC');
  await page.getByLabel('Damage type').selectOption('water');
  let submitted = new URLSearchParams();
  let attempt = 0;
  await page.route('**/__forms.html', route => {
    submitted = new URLSearchParams(route.request().postData() ?? '');
    attempt++;
    return route.fulfill({ status: attempt === 1 ? 503 : 200, contentType: 'text/plain', body: 'Receipt' });
  });
  await page.getByRole('button', { name: 'Request a free claim review' }).click();
  await expect(page.getByRole('alert')).toContainText('could not confirm');
  await expect(page.getByLabel('Brief description (optional)')).toHaveValue(/quoted \$12,500/);
  await page.getByRole('button', { name: 'Request a free claim review' }).click();
  await expect(page).toHaveURL(/\/free-claim-review\/thank-you\/$/);
  expect(Object.fromEntries(submitted)).toMatchObject({
    'form-name': 'claim-review', lead_type: 'estimate_review', landing_page: toolPath, form_page: toolPath,
  });
  expect(submitted.get('description')).toContain(story);
  expect(submitted.get('description')).toContain('Documents on hand');
});
