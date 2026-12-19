'use strict';

// Run against a static server with Chrome and Playwright available.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.SITE_URL || 'http://127.0.0.1:4173/';

async function check(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'no-preference' });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
  });
  const go = file => page.goto(new URL(file, base).href);
  const close = async () => {
    await page.keyboard.press('Escape');
    await page.locator('dialog[open]').waitFor({ state: 'detached' });
  };
  const dimensions = async () => {
    const wide = await page.evaluate(() => [...document.querySelectorAll('html, dialog[open], #media')]
      .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.id || el.tagName));
    assert.deepEqual(wide, [], page.url() + ' has horizontal overflow in ' + wide);
  };
  // Follow the navigation and check the targets of local links and fragment shortcuts.
  const targets = new Map();
  const links = [];
  for (const file of ['index', 'scanner', 'experiences', 'about', 'contact', 'privacy', 'terms']) {
    await go(file + '.html');
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('main h1').count(), 1);
    await dimensions();
    targets.set('/' + file + '.html', await page.locator('[id]').evaluateAll(nodes => nodes.map(el => el.id)));
    links.push(...await page.evaluate(() => [...document.links].filter(a => a.origin === location.origin)
      .map(a => [a.pathname, a.hash.slice(1)])));
    await page.click('.menu-toggle');
    assert.equal(await page.getAttribute('.menu-toggle', 'aria-expanded'), 'true');
    await page.keyboard.press('Escape');
    assert.equal(await page.getAttribute('.menu-toggle', 'aria-expanded'), 'false');
    await page.click('#settings');
    await dimensions();
    await close();
    if (file === 'contact') {
      await page.fill('#note', '  ');
      await page.click('#contact-form button');
      assert.equal(await page.locator('#note').evaluate(el => el.validity.customError), true);
      await page.fill('#note', 'Test');
      assert.equal(await page.locator('#note').evaluate(el => el.validity.valid), true);
    }
  }
  for (const [path, id] of links) {
    assert.ok(targets.has(path), path);
    if (id) assert.ok(targets.get(path).includes(id), path + '#' + id);
  }
  console.log('Seven pages, navigation, links, settings and contact validation passed.');

  const ready = async mode => {
    await page.locator('#viewer .adjust').waitFor();
    if (mode !== 'visual') await page.waitForFunction(() => document.querySelector('#media audio')?.duration === 9);
    assert.equal(await page.locator('#media audio').count(), Number(mode !== 'visual'));
    assert.equal(await page.locator('#media canvas:visible').count(), Number(mode !== 'sound'));
    assert.equal(await page.locator('.visual-transport:visible').count(), Number(mode === 'visual'));
    assert.equal(await page.locator('audio').evaluateAll(nodes => nodes.every(el => el.paused)), true);
    await dimensions();
  };
  for (const mode of ['sound', 'visual', 'both']) {
    await go('experiences.html');
    await page.click('a[href="scanner.html?mode=' + mode + '"]');
    await page.waitForLoadState('domcontentloaded');
    await page.locator('.modes input[value="' + mode + '"]:checked').waitFor({state:'attached'});
    for (const card of await page.locator('.sample').all()) {
      await card.click();
      await ready(mode);
      await close();
    }
    if (mode === 'visual') {
      await page.fill('#treat-name', 'Mango mochi');
      await page.press('#treat-name', 'Enter');
      await ready(mode);
      await page.click('.visual-transport button');
      await page.waitForFunction(() => document.querySelector('.visual-transport input').valueAsNumber > 0);
      await page.click('.visual-transport button');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.locator('.visual-transport').waitFor({ state: 'hidden' });
      assert.equal(await page.locator('#media canvas').isVisible(), true);
      await close();
      await page.emulateMedia({ reducedMotion: 'no-preference' });
    }
  }
  console.log('All sample and mode combinations, silent playback and reduced motion passed.');

  await go('scanner.html?mode=both&sample=cookie');
  await ready('both');
  assert.equal(await page.innerText('#viewer-title'), 'Cookie');
  await close();
  await page.setViewportSize({ width: 1024, height: 768 });
  await go('about.html');
  assert.equal(await page.locator('header a[href="scanner.html"]:visible').count(), 1);
  await dimensions();

  await page.setViewportSize({ width: 1280, height: 800 });
  await go('index.html');
  await page.click('#browse-library');
  assert.equal(await page.locator('.library-search input').evaluate(el => document.activeElement === el), true);
  await page.fill('.library-search input', 'chocolate');
  await page.locator('.library-list button').filter({ hasText: /Dark chocolate/i }).first().click();
  await ready('both');
  await page.locator('#media audio').evaluate(async el => {
    el.muted = true;
    await el.play();
    el.pause();
    el.currentTime = 4;
  });
  await page.waitForFunction(() => !document.querySelector('#media audio').seeking);
  await page.getByRole('button', { name: 'Back to library' }).click();
  assert.equal(await page.inputValue('.library-search input'), 'chocolate');
  assert.equal(await page.locator('#media audio, #media canvas').count(), 0);
  await close();
  await page.click('.treat-picks button');
  await ready('both');
  await page.click('.adjust summary');
  await page.fill('.adjust [type=color]', '#123456');
  await page.check('.save-choice input');
  await page.click('.adjust .primary');
  await page.waitForSelector('.adjust:not([open])', {state:'attached'});
  await close();
  await page.reload();
  await page.click('.treat-picks button');
  await ready('both');
  assert.equal(await page.innerText('.scene-hex'), '#123456');
  await page.click('.adjust summary');
  await page.getByRole('button', {name: 'Forget saved flavors'}).click();
  await page.waitForFunction(() => document.querySelector('.scene-hex')?.textContent !== '#123456');
  await ready('both');
  assert.notEqual(await page.innerText('.scene-hex'), '#123456');
  assert.deepEqual(errors, []);
  console.log('Library, playback, return navigation and saved color changes passed.');
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
