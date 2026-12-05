import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const status = (page) => page.locator('[data-status]');

test('renders every section without errors, broken assets or horizontal scroll', async ({ page }) => {
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('response', (response) => response.status() >= 400 && problems.push(`${response.status()} ${response.url()}`));

  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Work with Kompi. Watch it happen.');
  for (const name of ['No commands to memorize.', 'One shortcut. Then just talk.', 'It doesn’t wait on a server to hear you.',
    'Quick, never reckless.', 'Works in the apps you already use.', 'Fair questions.', 'Your Mac is listening. Almost.']) {
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await expect(page.getByText('measured on an M1 Mac')).toHaveCount(3);
  await expect(page.getByText('placeholder text · founder to replace')).toBeVisible();

  await page.locator('.final__art').scrollIntoViewIfNeeded();
  await expect(page.locator('.final__art')).toHaveJSProperty('complete', true);
  expect(await page.locator('.final__art').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  expect(problems).toEqual([]);
});

test('has no detectable accessibility violations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect(results.violations.map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target).join(', ')}`)).toEqual([]);
});

test('hero demo plays the spoken command through to done, and pauses', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveClass(/motion/);
  await expect(status(page)).toHaveText('› listening', { timeout: 5_000 });
  await expect(status(page)).toHaveText('› “abre firefox y pon youtube”', { timeout: 5_000 });
  await expect(status(page)).toHaveText('› opening youtube in firefox', { timeout: 3_000 });
  await expect(page.locator('[data-browser]')).toHaveClass(/is-open/, { timeout: 3_000 });
  await expect(page.locator('[data-url]')).toHaveText('youtube.com', { timeout: 4_000 });
  await expect(status(page)).toHaveText('✓ done · 2.3s', { timeout: 4_000 });

  const toggle = page.locator('[data-demo-toggle]');
  await expect(toggle).toHaveText('pause demo');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(toggle).toHaveText('play demo');
  const frozen = await status(page).textContent();
  await page.waitForTimeout(3_000);
  await expect(status(page)).toHaveText(frozen);

  await toggle.click();
  await expect(status(page)).toHaveText('■ stopped · nothing else runs', { timeout: 10_000 });
});

test('the longest spoken line fits the status pill', async ({ page }) => {
  await page.goto('/');
  await expect(status(page)).toHaveText('› “abre firefox y pon youtube”', { timeout: 8_000 });
  const clipped = await status(page).evaluate((element) => element.scrollWidth - element.clientWidth);
  expect(clipped).toBeLessThanOrEqual(1);
});

test('watch it work restarts the demo from the beginning', async ({ page }) => {
  await page.goto('/');
  await expect(status(page)).toHaveText('✓ done · 2.3s', { timeout: 15_000 });
  await page.getByRole('link', { name: /watch it work/i }).click();
  await expect(status(page)).toHaveText('› press ⌃⌥o and talk');
  await expect(page.locator('#demo')).toBeFocused();
});

test('reduced motion shows a static final frame and a transcript', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('html')).not.toHaveClass(/motion/);
  await expect(status(page)).toHaveText('✓ done · 2.3s');
  await expect(page.locator('[data-browser]')).toHaveClass(/is-open/);
  await expect(page.locator('.demo__log')).toBeVisible();
  await expect(page.locator('[data-demo-toggle]')).toBeHidden();
  const animation = await page.locator('.aurora__band--one').evaluate((element) => getComputedStyle(element).animationName);
  expect(animation).toBe('none');
  await page.waitForTimeout(1_500);
  await expect(status(page)).toHaveText('✓ done · 2.3s');
});

test('waitlist posts the email and confirms', async ({ page }) => {
  let body;
  await page.route('**/api/waitlist', async (route) => {
    body = route.request().postDataJSON();
    await route.fulfill({ status: 201, body: '{}' });
  });
  await page.goto('/');
  const form = page.locator('#waitlist');
  await form.getByLabel('Email address').fill('ada@example.com');
  await form.getByRole('button', { name: 'Get early access' }).click();
  await expect(form.getByRole('status')).toHaveText('✓ you’re on the list. we’ll email you when it’s your turn.');
  await expect(form.getByLabel('Email address')).toHaveValue('');
  expect(body).toEqual({ email: 'ada@example.com', source: 'hero' });
});

test('waitlist reports a failed request', async ({ page }) => {
  await page.route('**/api/waitlist', (route) => route.fulfill({ status: 500, body: '' }));
  await page.goto('/');
  const form = page.locator('form[data-waitlist]').last();
  await form.getByLabel('Email address').fill('ada@example.com');
  await form.getByRole('button', { name: 'Get early access' }).click();
  await expect(form.getByRole('status')).toHaveText('× couldn’t save that. try again in a minute.');
  await expect(form.getByLabel('Email address')).toHaveValue('ada@example.com');
});

test('waitlist refuses an invalid email before sending', async ({ page }) => {
  let requests = 0;
  await page.route('**/api/waitlist', (route) => { requests += 1; return route.fulfill({ status: 201, body: '{}' }); });
  await page.goto('/');
  const form = page.locator('#waitlist');
  await form.getByLabel('Email address').fill('not-an-email');
  await form.getByRole('button', { name: 'Get early access' }).click();
  expect(await form.getByLabel('Email address').evaluate((input) => input.validity.valid)).toBe(false);
  expect(requests).toBe(0);
});

test('nav call to action focuses the email field', async ({ page }) => {
  await page.goto('/');
  await page.locator('.nav').getByRole('link', { name: 'Get early access' }).click();
  await expect(page.locator('#email-hero')).toBeFocused();
});

test('FAQ answers open and close', async ({ page }) => {
  await page.goto('/');
  const question = page.getByText('Do I need a cloud account?');
  const answer = page.getByText(/uses your own OpenAI API key/);
  await expect(answer).toBeHidden();
  await question.click();
  await expect(answer).toBeVisible();
  await question.click();
  await expect(answer).toBeHidden();
});

test('just talk phrases type in when scrolled into view', async ({ page }) => {
  await page.goto('/');
  const phrase = page.locator('[data-phrases] li').first();
  await phrase.scrollIntoViewIfNeeded();
  await expect(phrase).toHaveText('› scroll down slowly');
  await expect(page.locator('[data-phrases] li').last()).toHaveText('■ para', { timeout: 5_000 });
  await expect(page.locator('[data-phrases] .rest').last()).toHaveText('');
});
