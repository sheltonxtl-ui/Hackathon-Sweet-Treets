'use strict';

// Run with a local static server and Playwright. Use the site's illustrations
// as repeatable inputs to the real model, including through a simulated camera.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const url = process.env.SCANNER_URL || 'http://127.0.0.1:4173/scanner.html';

async function check(browser) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  const requests = [];
  const external = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (/^https?:/.test(request.url())) {
      requests.push(request.url());
      assert.equal(request.method(), 'GET');
      if (new URL(request.url()).origin !== new URL(url).origin) external.push(request.url());
    }
  });
  await page.goto(url);
  await page.evaluate(async () => {
    Object.defineProperty(window, 'LanguageModel', { value: undefined, configurable: true });
    const sheet = new Image();
    sheet.src = 'assets/patisserie.png';
    await sheet.decode();
    window.fixture = index => {
      const canvas = document.createElement('canvas');
      const side = sheet.width / 4;
      canvas.width = canvas.height = side;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, side, side);
      if (index >= 0) ctx.drawImage(sheet, index * side, sheet.height - side, side, side, 0, 0, side, side);
      return canvas;
    };
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = window.fixture(0).captureStream(5);
      window.track = stream.getVideoTracks()[0];
      return stream;
    };
  });
  const click = text => page.getByRole('button', { name: text, exact: true }).click();
  const close = () => page.locator('#viewer .close').click();
  const mode = value => page.locator('.modes input[value="' + value + '"]').check();
  const upload = async index => {
    const png = await page.evaluate(i => window.fixture(i).toDataURL().split(',')[1], index);
    await page.locator('#picker').setInputFiles({
      name: 'anonymous.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64')
    });
  };
  const result = async (name, audio, colors) => {
    await page.locator('.photo-match').waitFor();
    assert.equal(await page.locator('#viewer-title').innerText(), name);
    if (audio) await page.waitForFunction(() => document.querySelector('#media audio')?.duration === 9);
    assert.equal(await page.locator('#media audio').count(), Number(audio));
    assert.equal(await page.locator('.swatches').count(), Number(colors));
    assert.equal(await page.locator('.flavor-scene canvas:visible').count(), Number(colors));
    if (colors) assert.match(await page.locator('.scene-hex').innerText(), /^#[0-9A-F]{6}$/);
    assert.ok(await page.locator('#viewer').evaluate(el => el.scrollWidth <= el.clientWidth));
  };
  await click('Open camera');
  await click('Take photo');
  await click('Retake photo');
  await click('Take photo');
  assert.equal(await page.evaluate(() => window.track.readyState), 'ended');
  assert.ok(!requests.some(path => path.includes('/vision/')));
  await click('Scan treat');
  await result('Chocolate chip cookie', true, true);
  await click('Change treat');
  await page.locator('#photo-name').fill('dark choc');
  await click('Dark chocolate');
  await result('Dark chocolate', true, true);
  assert.match(await page.locator('.score-name').innerText(), /Afterimage/);
  await close();

  await mode('visual');
  await upload(1);
  await click('Scan treat');
  await result('Ice cream', false, true);
  await close();

  await mode('sound');
  await upload(2);
  await click('Scan treat');
  await result('Cupcake', true, false);
  await close();

  await upload(-1);
  await click('Scan treat');
  await page.locator('#photo-name').waitFor();
  assert.match(await page.locator('#message').innerText(), /No clear match/);
  await page.locator('#photo-name').fill('spiral & glaze');
  const search = page.locator('.photo-search a');
  const query = new URL(await search.getAttribute('href'));
  assert.equal(query.origin, 'https://www.google.com');
  assert.equal(query.searchParams.get('q'), 'spiral & glaze');
  assert.equal(await search.getAttribute('rel'), 'noopener noreferrer');
  await page.locator('#photo-name').fill('Pepsi');
  await page.locator('#photo-name').press('Enter');
  await result('Pepsi', true, false);
  await close();

  await page.route('**/treats.onnx', route => route.abort(), { times: 1 });
  await upload(3);
  await click('Scan treat');
  await click('Try scan again');
  await result('Macaron', true, false);
  await close();

  // Simulate an installed model naming a dessert outside the local library.
  await page.evaluate(() => {
    Object.defineProperty(window, 'LanguageModel', { configurable: true, value: {
      availability: async opts => opts.expectedInputs.some(t => t.type === 'image') ? 'available' : 'unavailable',
      create: async () => ({
        prompt: async ([{ content }]) => {
          if (content[1].value.width !== 512 || content[1].type !== 'image') throw Error('Missing crop');
          return JSON.stringify({ isTreat: true, name: 'Kardemummabulle', traits: ['sweet', 'rich', 'chewy'] });
        },
        destroy: () => { window.released = true; }
      })
    } });
  });
  await mode('both');
  await upload(-1);
  await click('Scan treat');
  await result('Kardemummabulle', true, true);
  assert.ok(await page.evaluate(() => window.released));
  assert.match(await page.locator('.photo-match').innerText(), /Photo estimate/);
  assert.match(await page.locator('.flavor-list').innerText(), /chewy/i);
  assert.equal(new URL(await search.getAttribute('href')).searchParams.get('q'), 'Kardemummabulle');
  await click('Change treat');
  await page.locator('#photo-name').fill('Kanelbulle');
  await page.locator('#photo-name').press('Enter');
  await result('Kanelbulle', true, true);
  assert.match(await page.locator('#message').innerText(), /estimated from your photo/);
  await click('Change treat');
  await page.locator('#photo-name').fill('Pepsi');
  await page.locator('#photo-name').press('Enter');
  await result('Pepsi', true, true);
  assert.equal(await search.count(), 0);
  await close();

  // Keep the download in flight until the user switches to manual entry.
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/treats.onnx', async route => {
    await pending;
    await route.abort();
  }, { times: 1 });
  await upload(0);
  const loading = page.waitForRequest('**/treats.onnx');
  await click('Scan treat');
  await loading;
  await click('Enter name instead');
  release();
  await page.locator('#photo-name').waitFor();
  await close();
  await page.locator('#picker').setInputFiles({name:'invalid.png', mimeType:'image/png', buffer:Buffer.from('bad')});
  await page.getByText('Photo unavailable').waitFor();
  await close();
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Blocked', 'NotAllowedError'); };
  });
  await click('Open camera');
  await page.getByText('Camera unavailable').waitFor();
  await close();
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log('Camera, upload, modes, correction, no match, retry and cancellation passed.');

  // Force an uncertain first pass. Use the real image encoder for both
  // references and serve deterministic search results without internet access.
  await page.evaluate(() => { delete window.LanguageModel; });
  await page.route('**/vision/match.mjs', route => route.fulfill({
    contentType: 'text/javascript',
    body: `export function rankMatches() { return { choices: ['Cookie'] }; }
      export function describePhoto() { return { name:'Round pastry', traits:['sweet'] }; }`
  }));
  const png = await page.evaluate(() => [0, 1].map(i => window.fixture(i).toDataURL().split(',')[1]));
  const headers = { 'Access-Control-Allow-Origin': '*' };
  const pages = ['Ice cream', 'Chocolate chip cookie'].map((title, i) => ({
    pageid: 100 + i, title, description: 'Sweet dessert',
    thumbnail: { source: 'https://upload.wikimedia.org/wikipedia/commons/thumb/test/' + (1 - i) + '.png' }
  }));
  let offline = false;
  await page.route('https://en.wikipedia.org/w/api.php**', route => offline ? route.abort() :
    route.fulfill({ headers, json: { query: { pages } } }));
  await page.route('https://upload.wikimedia.org/**', route => route.fulfill({
    headers, contentType: 'image/png', body: Buffer.from(png[route.request().url().endsWith('0.png') ? 0 : 1], 'base64')
  }));
  await upload(0);
  await page.locator('.web-option input').uncheck();
  await click('Scan treat');
  await result('Round pastry', true, true);
  assert.deepEqual(external, []);
  await close();
  await upload(0);
  await click('Scan treat');
  await result('Chocolate chip cookie', true, true);
  assert.match(await page.locator('.score-name').innerText(), /Nylon guitar/);
  assert.equal(await search.getAttribute('href'), 'https://en.wikipedia.org/?curid=101');
  assert.equal(external.length, 4);
  assert.ok(external.every(link => !link.includes('data:') && link.length < 600));
  await close();
  offline = true;
  await upload(0);
  await click('Scan treat');
  await result('Round pastry', true, true);
  await page.getByText(/Web photos unavailable/).waitFor();
  assert.deepEqual(errors, []);
  console.log('Web opt-out, image comparison, source, sound and offline fallback passed.');
}

(async () => {
  const browser = await chromium.launch({ channel: 'chrome' });
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
