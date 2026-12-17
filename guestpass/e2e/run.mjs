// End-to-end check of the thin-slice loop at the Figma frame size (393 x 852), against the local demo backend.
// splash → sign up → host an event → find it via search → get a pass → see QR → host checks the pass in.
// Usage: npm run build && npm run e2e   (uses the Playwright already installed on the machine)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { AxeBuilder } = require('@axe-core/playwright');

const PORT = 4179;
const BASE = `http://localhost:${PORT}`;
const SHOTS = new URL('./screenshots/', import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });

// Run Vite's own entry with this Node (not through npx) so server.kill() stops the real server process.
const viteBin = new URL('../node_modules/vite/bin/vite.js', import.meta.url).pathname;
const server = spawn(process.execPath, [viteBin, 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'pipe' });
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('preview server did not start')), 20000);
  server.stdout.on('data', (d) => String(d).includes('Local') && (clearTimeout(t), resolve()));
});

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 393, height: 852 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  geolocation: { latitude: 43.6532, longitude: -79.4302 },
  permissions: ['geolocation'],
  serviceWorkers: 'block',
});
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

const results = [];
async function step(name, fn) {
  try {
    await fn();
    results.push(['PASS', name]);
  } catch (e) {
    results.push(['FAIL', name, e.message.split('\n')[0]]);
    await page.screenshot({ path: `${SHOTS}fail-${name.replace(/\W+/g, '-')}.png` });
    throw e;
  }
}
async function a11y(name) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  for (const v of serious) console.log(`  axe ${name}: ${v.id} (${v.impact}) ×${v.nodes.length} → ${v.nodes[0]?.target}`);
  assert.equal(serious.length, 0, `${serious.length} serious/critical axe violations on ${name}`);
}
const shot = (n) => page.screenshot({ path: `${SHOTS}${n}.png` });
const signOut = async () => {
  await page.goto(`${BASE}/profile`);
  await page.getByRole('button', { name: 'Sign out' }).click();
  await page.waitForURL(`${BASE}/`);
};

const eventName = `E2E Supper Club ${Date.now() % 10000}`;
let code = '';

try {
  await step('splash renders', async () => {
    await page.goto(BASE);
    await page.getByRole('heading', { name: 'guestpass' }).waitFor();
    await page.waitForLoadState('networkidle');
    await shot('01-splash');
    await a11y('splash');
  });

  await step('tutorial is skippable and leads to sign up', async () => {
    await page.getByRole('link', { name: 'Get started' }).click();
    await page.getByRole('heading', { name: 'Find things to do nearby' }).waitFor();
    await shot('02-tutorial');
    await page.getByRole('button', { name: 'Skip' }).click();
    await page.waitForURL(/\/signup$/);
  });

  await step('sign up shows errors, then creates the host account', async () => {
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.getByRole('alert').waitFor();
    await page.getByLabel('Your name').fill('Hana Host');
    await page.getByLabel('Handle').fill('hanahost');
    await page.getByLabel('Email').fill('hana@example.com');
    await page.getByLabel('Password').fill('correct horse');
    await shot('03-signup');
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.waitForURL(/\/home$/);
  });

  await step('home shows date chips, featured carousel and rails', async () => {
    await page.getByRole('button', { name: 'Today' }).waitFor();
    await page.getByRole('list', { name: 'Featured events' }).waitFor();
    await page.getByRole('heading', { name: 'More like this' }).waitFor();
    await page.waitForTimeout(500);
    await shot('04-home');
    await page.screenshot({ path: `${SHOTS}04-home-full.png`, fullPage: true });
    await a11y('home');
    await page.getByRole('button', { name: 'Weekend' }).click();
    await page.getByRole('button', { name: 'Weekend', pressed: true }).waitFor();
  });

  await step('host creates a public event', async () => {
    await page.getByRole('button', { name: 'Menu' }).click();
    await page.getByRole('link', { name: 'Host an event' }).click();
    await page.waitForURL(/\/create$/);
    await page.getByLabel('Event name').fill(eventName);
    await page.getByLabel('Venue').fill('Brockton Collective');
    await page.getByLabel('Address').fill('1300 Dundas St W, Toronto');
    await page.getByRole('button', { name: /Pin to my current location/ }).click();
    await page.getByText('Pinned near your current position').waitFor();
    await page.getByLabel('Category').selectOption('food');
    await page.getByLabel('Tags').fill('Potluck, Long table');
    await page.getByLabel('Description').fill('Bring a dish to share.');
    await shot('05-create');
    await a11y('create');
    await page.getByRole('button', { name: 'Publish event' }).click();
    await page.getByRole('heading', { name: eventName }).waitFor();
    await page.getByRole('link', { name: /Guests/ }).waitFor();
    await shot('06-event-host');
  });

  await step('host edits the event', async () => {
    await page.getByRole('link', { name: /Edit/ }).click();
    await page.getByLabel('Description').fill('Bring a dish to share. Doors at 7.');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await page.getByText('Doors at 7.').waitFor();
  });

  await signOut();

  await step('guest signs up and finds the event by search', async () => {
    await page.goto(`${BASE}/signup`);
    await page.getByLabel('Your name').fill('Gus Guest');
    await page.getByLabel('Handle').fill('gusguest');
    await page.getByLabel('Email').fill('gus@example.com');
    await page.getByLabel('Password').fill('correct horse');
    await page.getByRole('button', { name: 'Create account' }).click();
    await page.waitForURL(/\/home$/);
    await page.getByRole('link', { name: 'Search' }).click();
    await page.getByLabel('Search events, places and hosts').fill('qwxz nothing');
    await page.getByText('No results for').waitFor();
    await shot('07-search-empty');
    await page.getByLabel('Search events, places and hosts').fill('supper club');
    await page.getByRole('link', { name: new RegExp(eventName) }).waitFor();
    await shot('08-search-results');
    await a11y('search');
  });

  await step('nearby lists events within 50 miles with distances', async () => {
    await page.getByLabel('Search events, places and hosts').fill('');
    await page.getByRole('button', { name: /Nearby/ }).click();
    await page.getByRole('heading', { name: /Nearby · within 50 miles/ }).waitFor();
    await page.getByText(/mi away|Right here/).first().waitFor();
    await shot('09-nearby');
  });

  await step('guest gets a free pass with a QR code', async () => {
    await page.getByLabel('Search events, places and hosts').fill('supper club');
    await page.getByRole('link', { name: new RegExp(eventName) }).click();
    await page.getByRole('button', { name: 'Get a free pass' }).click();
    await page.waitForURL(/\/t\//);
    await page.getByRole('img', { name: /QR code for pass/ }).waitFor();
    code = (await page.locator('p', { hasText: /^[0-9A-Z]{5}-[0-9A-Z]{5}$/ }).first().textContent()).trim();
    assert.match(code, /^[0-9A-Z]{5}-[0-9A-Z]{5}$/);
    await shot('10-pass');
    await a11y('pass');
    await page.goto(`${BASE}/passes`);
    await page.getByRole('link', { name: new RegExp(eventName) }).waitFor();
    await shot('11-passes');
  });

  await signOut();

  await step('host checks the guest in at the door', async () => {
    await page.goto(`${BASE}/signin`);
    await page.getByLabel('Email').fill('hana@example.com');
    await page.getByLabel('Password').fill('wrong password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.getByRole('alert').filter({ hasText: 'do not match' }).waitFor();
    await page.getByLabel('Password').fill('correct horse');
    await page.getByRole('button', { name: 'Sign in' }).click();
    await page.waitForURL(/\/home$/);
    await page.goto(`${BASE}/passes`);
    await page.getByRole('button', { name: 'Hosting' }).click();
    await page.getByRole('link', { name: new RegExp(eventName) }).click();
    await page.getByRole('link', { name: /Guests/ }).click();
    await page.getByText('Gus Guest').waitFor();
    await page.getByLabel('Or enter the code on the pass').fill(code.toLowerCase());
    await page.getByRole('button', { name: 'Check in', exact: true }).click();
    await page.getByText('Gus Guest is checked in.').waitFor();
    await page.getByLabel('Or enter the code on the pass').fill(code);
    await page.getByRole('button', { name: 'Check in', exact: true }).click();
    await page.getByText('already checked in').waitFor();
    await shot('12-checkin');
    await a11y('checkin');
  });

  await step('host cancels; card shows "Event is canceled"', async () => {
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Cancel event' }).click();
    await page.getByRole('button', { name: 'Yes, cancel event' }).click();
    await page.getByText('Event is canceled').first().waitFor();
    await shot('13-canceled');
  });

  await step('component gallery renders', async () => {
    await page.goto(`${BASE}/dev/components`);
    await page.getByRole('heading', { name: 'Large card (334:204)' }).waitFor();
    await page.screenshot({ path: `${SHOTS}14-components.png`, fullPage: true });
  });

  assert.deepEqual(errors, [], `console errors: ${errors.join(' | ')}`);
  results.push(['PASS', 'no console errors']);
} finally {
  for (const r of results) console.log(r.join('  '));
  await browser.close();
  server.kill();
}
