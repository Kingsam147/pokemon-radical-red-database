import { test, expect } from '@playwright/test';

test.describe('Damage calculation accuracy', () => {
  test('damage calculator page loads without errors', async ({ page }) => {
    const errors: { text: string; url: string }[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push({ text: msg.text(), url: msg.location().url });
    });

    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Filter out known non-critical errors (e.g. auth redirects, missing assets).
    // "Failed to load resource" console messages don't include the failing URL in
    // their text — it's only available via msg.location().url — so both need
    // checking to catch the Vercel/Cloudflare analytics scripts that only work on
    // a real deployed domain, not localhost/CI.
    // /public/enemy-preview 404s when no enemy teams are seeded yet — a valid,
    // expected state (see enemy-preview-fast-path.spec.ts and
    // enemyPreviewService.test.js), not a page error.
    const criticalErrors = errors.filter(e =>
      !e.text.includes('401') &&
      !e.text.includes('favicon') &&
      !e.text.includes('ERR_ABORTED') &&
      !e.text.includes('cloudflareinsights.com') &&
      !e.url.includes('cloudflareinsights.com') &&
      !e.url.includes('_vercel/insights') &&
      !e.url.includes('/public/enemy-preview')
    );
    expect(criticalErrors.map(e => e.text)).toHaveLength(0);
  });

  test('turn editor section is present on page', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // The TurnEditor component should be visible
    const turnSection = page.locator('[class*="turn"]').first();
    await expect(turnSection).toBeVisible();
  });

  test('battle effects controls are accessible', async ({ page }) => {
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Weather/terrain controls should be present somewhere in the page
    const pageContent = await page.content();
    expect(pageContent).toContain('Sun');
  });

  test('damage is calculated in the browser without any server calc requests', async ({ page }) => {
    const calcRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/misc/damage')) calcRequests.push(request.url());
    });

    await page.goto('/');
    await page.waitForLoadState('networkidle');

    expect(calcRequests).toHaveLength(0);
  });
});
