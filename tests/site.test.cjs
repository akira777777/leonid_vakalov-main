const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium } = require('playwright-core');
const jsQR = require('jsqr');

let browser;
before(async () => {
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => browser?.close());

async function openPage(t, route, options = {}, beforeNavigation) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, ...options });
  const errors = [];
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  page.setDefaultTimeout(5000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    // Expected HTTP errors are exercised explicitly by API mocks below.
    const expectedTrainerResponse = route === '/admin/' &&
      message.location().url.endsWith('/api/trainer') && /status of (401|404)/.test(message.text());
    if (message.type() === 'error' && !expectedTrainerResponse) errors.push(message.text());
  });
  // Serve files from this checkout and keep every browser request local.
  await page.route('**/*', async request => {
    const url = new URL(request.request().url());
    const file = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
    if (url.origin === 'http://localhost' && /^\/[\w./-]+$/.test(file)) {
      try {
        return await request.fulfill({ path: path.join(__dirname, '..', file) });
      } catch (error) {
        errors.push(error.message);
      }
    }
    errors.push(url.href);
    await request.abort();
  });
  if (beforeNavigation) await beforeNavigation(page);
  await page.goto('http://localhost' + route);
  await page.evaluate(() => document.fonts.ready);
  return page;
}

test('Disabled analytics does not persist attribution; changing language preserves campaign parameters', async t => {
  const page = await openPage(t, '/?lang=ru&utm_source=campaign#about');
  assert.deepEqual(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]
    .filter(key => key.startsWith('lv_utm_'))), []);
  await page.click('.header-controls [data-lang=en]');
  const url = new URL(page.url());
  assert.equal(url.pathname, '/en/');
  assert.equal(url.searchParams.get('utm_source'), 'campaign');
  assert.equal(url.searchParams.has('lang'), false);
  assert.equal(url.hash, '#about');
});

test('Serbian metadata retains the complete quoted description', async t => {
  const page = await openPage(t, '/sr/', { javaScriptEnabled: false });
  const description = await page.locator('meta[name=description]').getAttribute('content');
  assert.match(description, /konverzacijski klub.*mini-pansion/);
});

test('Trainer first login, password activation, session restore and logout', async t => {
  let activated = false, authenticated = false;
  const calls = [];
  const page = await openPage(t, '/admin/', {}, async page => {
    await page.route('**/api/trainer', async route => {
      const input = route.request().postDataJSON();
      calls.push(input.action);
      if (input.action === 'login') {
        if (!activated && input.password === 'temporary') {
          if (!input.nextPassword) return route.fulfill({ json: { setup: true } });
          assert.equal(input.nextPassword, 'new-secret-password');
          activated = authenticated = true;
          return route.fulfill({ json: { ok: true } });
        }
        return route.fulfill({ status: 401, json: {} });
      }
      if (input.action === 'logout') {
        authenticated = false;
        return route.fulfill({ json: {} });
      }
      if (input.action === 'load') return route.fulfill(authenticated
        ? { json: { bookings: [], clients: [], dogs: [], expiresAt: Math.floor(Date.now() / 1000) + 60 } }
        : { status: 401, json: {} });
      throw new Error('Unexpected API request');
    });
  });
  await page.fill('#password', 'temporary');
  await page.click('#loginSubmit');
  await page.locator('#setupFields').waitFor({ state: 'visible' });
  await page.fill('#password', 'temporary');
  await page.fill('#nextPassword', 'new-secret-password');
  await page.fill('#confirmPassword', 'different-password');
  await page.click('#loginSubmit');
  assert.equal(calls.filter(action => action === 'login').length, 1);
  await page.fill('#confirmPassword', 'new-secret-password');
  await page.click('#loginSubmit');
  await page.locator('#workspace').waitFor({ state: 'visible' });
  await page.reload();
  await page.locator('#workspace').waitFor({ state: 'visible' });
  await checkWidths(page);
  await Promise.all([page.waitForResponse(response => response.url().endsWith('/api/trainer') &&
    response.request().postDataJSON().action === 'logout'), page.click('#logout')]);
  await page.locator('#gate').waitFor({ state: 'visible' });
  await page.reload();
  await page.locator('#login').waitFor({ state: 'visible' });
  assert.ok(await page.isHidden('#workspace'));
});

test('Trainer demo works on phones: browse, open, edit and return to the list', async t => {
  const page = await openPage(t, '/admin/?demo', { viewport: { width: 390, height: 844 } });
  assert.ok(await page.isVisible('#list'));
  assert.ok(await page.isHidden('#detail'));
  await page.locator('#list .row').first().click();
  assert.ok(await page.isHidden('#list'));
  assert.ok(await page.isVisible('#detail'));
  assert.ok((await page.locator('aside').boundingBox()).height < 180, 'Mobile navigation should stay compact');
  await page.fill('#notes', 'New note for local test');
  await page.click('[data-action=save]');
  assert.equal(await page.inputValue('#notes'), 'New note for local test');
  await page.click('[data-action=back]');
  assert.ok(await page.isVisible('#list'));
  assert.ok(await page.isHidden('#detail'));
  await page.click('[data-tab=clients]');
  await page.click('#add');
  await page.fill('#editForm [name=name]', 'Demo client');
  await page.fill('#editForm [name=contact]', '@demo_client');
  await page.click('#editForm button.primary');
  assert.equal(await page.textContent('#detail h2'), 'Demo client');
  await checkWidths(page);
});

test('Trainer inbox keeps keyboard focus when switching filters and opening a booking', async t => {
  const page = await openPage(t, '/admin/?demo');
  await page.locator('[data-filter=closed]').press('Enter');
  assert.equal(await page.locator(':focus').getAttribute('data-filter'), 'closed');
  await page.locator('#list .row').nth(1).press('Enter');
  assert.equal(await page.locator(':focus').getAttribute('id'), 'detail');
  await page.keyboard.press('Tab');
  assert.equal(await page.locator(':focus').getAttribute('id'), 'status');
});

test('Trainer protects unsaved client and dog card edits on Escape and close', async t => {
  const page = await openPage(t, '/admin/?demo');
  for (const tab of ['clients', 'dogs']) {
    await page.click(`[data-tab=${tab}]`);
    const edit = page.locator('#detail [data-action=edit]');
    await edit.click();
    assert.equal(await page.evaluate(() =>
      window.dispatchEvent(new Event('beforeunload', { cancelable: true }))), true);
    await page.keyboard.press('Escape');
    await page.locator('#editor').waitFor({ state: 'hidden' });

    await edit.click();
    const notes = page.locator('#editForm [name=notes]');
    await notes.fill('Карточка с черновиком');
    assert.equal(await page.evaluate(() =>
      window.dispatchEvent(new Event('beforeunload', { cancelable: true }))), false);
    const declined = page.waitForEvent('dialog').then(async dialog => {
      assert.match(dialog.message(), /без сохранения/);
      await dialog.dismiss();
    });
    await Promise.all([declined, page.keyboard.press('Escape')]);
    assert.equal(await notes.inputValue(), 'Карточка с черновиком');
    assert.equal(await page.isVisible('#editor'), true);

    const accepted = page.waitForEvent('dialog').then(async dialog => {
      assert.match(dialog.message(), /без сохранения/);
      await dialog.accept();
    });
    await Promise.all([accepted, page.click('#editForm [data-action=cancel]')]);
    await page.locator('#editor').waitFor({ state: 'hidden' });
    await edit.click();
    assert.equal(await notes.inputValue(), '');
    await page.keyboard.press('Escape');
  }
});

test('Trainer paginates all three lists and searches beyond the first page', async t => {
  const { previewData } = await import('../admin/demo.js');
  const sample = previewData();
  const records = Object.fromEntries(Object.entries(sample).map(([table, rows]) => [table,
    Array.from({ length: 103 }, (_, index) => ({
      ...rows[0], id: table + index, name: 'Запись ' + (index + 1),
      client_id: table === 'clients' ? undefined : 'clients' + index,
    })),
  ]));
  const page = await openPage(t, '/admin/', {}, page =>
    page.route('**/api/trainer', route => route.fulfill({ json: records })));
  const rows = page.locator('#list .row');
  for (const tab of ['bookings', 'clients', 'dogs']) {
    await page.click(`[data-tab=${tab}]`);
    assert.equal(await rows.count(), 50);
    assert.equal(await page.textContent('#pageRange'), '1–50 из 103');
    await page.click('#nextPage');
    assert.equal(await rows.count(), 50);
    assert.equal(await page.textContent('#pageRange'), '51–100 из 103');
    await page.click('#nextPage');
    assert.equal(await rows.count(), 3);
    assert.equal(await page.textContent('#pageRange'), '101–103 из 103');
    await page.click('#previousPage');
    await page.fill('#search', 'Запись 103');
    assert.equal(await rows.count(), 1);
    assert.match(await rows.first().innerText(), /Запись 103/);
    assert.equal(await page.isVisible('#pagination'), false);
  }
  await page.fill('#search', '');
  await checkWidths(page);
});

test('Trainer shows a specific warning when a booking disappears before linking', async t => {
  const { previewData } = await import('../admin/demo.js');
  const page = await openPage(t, '/admin/', {}, page => page.route('**/api/trainer', route => {
    const action = route.request().postDataJSON().action;
    return action === 'load'
      ? route.fulfill({ json: previewData() })
      : route.fulfill({ status: 404, json: {} });
  }));
  await page.click('[data-action=link]');
  await page.locator('#notice').waitFor({ state: 'visible' });
  assert.equal(await page.textContent('#notice'), 'Заявка больше недоступна. Обновите список.');
});

test('Trainer locks the workspace and clears the open card when the session expires', async t => {
  const { previewData } = await import('../admin/demo.js');
  const start = new Date('2026-01-01T12:00:00Z');
  const page = await openPage(t, '/admin/', {}, async page => {
    await page.clock.install({ time: start });
    await page.route('**/api/trainer', route => route.fulfill({
      json: { ...previewData(), expiresAt: start.getTime() / 1000 + 30 },
    }));
  });
  await page.click('[data-tab=clients]');
  await page.click('#detail [data-action=edit]');
  await page.fill('#editForm [name=notes]', 'Черновик для проверки');
  await page.clock.fastForward(31000);
  await page.locator('#gate').waitFor({ state: 'visible' });
  assert.equal(await page.textContent('#loginError'), 'Сеанс завершён. Войдите снова.');
  assert.equal(await page.locator('#editForm input, #editForm textarea, #list .row').count(), 0);
});

async function checkWidths(page) {
  for (const width of [1440, 1121, 1024, 768, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 820 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width,
      `Overflow on ${page.url()} at ${width}px`);
  }
}

for (const [lang, route, channel] of [['ru', '/', 't.me'], ['en', '/en/', 'wa.me'], ['sr', '/sr/', 'viber:']]) {
  test(`${lang} — translations, photos, contacts and responsive layout`, async t => {
    const page = await openPage(t, route);
    assert.equal(await page.getAttribute('html', 'lang'), lang);
    assert.ok((await page.getAttribute('#heroDirectMessengerBtn', 'href')).includes(channel));
    assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[data-i18n]')]
      .filter(el => !el.textContent.trim()).map(el => el.dataset.i18n)), []);
    assert.equal(await page.locator('.price-card').count(), 4);
    await page.locator('.main-nav a[href="#instagram"]').press('Enter');
    await page.locator('.insta-card').first().waitFor();
    assert.equal(await page.locator('.insta-card').count(), 16);
    const heroPrices = await page.locator('#heroFunnels [data-funnel-price]').allTextContents();
    assert.equal(heroPrices.length, 3);
    assert.ok(heroPrices.every(text => /RSD\s*\/\s*\S/.test(text)));
    assert.doesNotMatch(await page.locator('#heroFunnels').innerText(), /undefined/);
    const images = await page.evaluate(() => Promise.all([...document.images].map(async img => {
      img.loading = 'eager';
      await img.decode();
      return img.currentSrc;
    })));
    assert.ok(images.every(src => src.endsWith('.avif')));
    assert.equal(new Set(images).size, 19);
    await checkWidths(page);
    await page.click('#mobileMenuToggle');
    assert.ok(await page.isVisible('#mobileDrawer'));
    await page.click('#mobileDrawer a[href="#pricing"]');
    assert.ok(await page.isHidden('#mobileDrawer'));
  });
}

test('High-density display loads the large hero and the first screen works without JS', async t => {
  const page = await openPage(t, '/en/', { deviceScaleFactor: 2, javaScriptEnabled: false });
  assert.match(await page.locator('.hero-photo-frame img').evaluate(img => img.currentSrc), /enhanced\.avif$/);
  assert.equal(await page.locator('.hero-copy').evaluate(el => getComputedStyle(el).opacity), '1');
  assert.match(await page.textContent('.hero-subtitle'), /dog/i);
  assert.ok(await page.locator('#booking .fallback-actions > a').isVisible());
  assert.ok(await page.locator('.header-controls').isHidden());
});

test('Language follows direct links, switches and navigation to the card', async t => {
  const page = await openPage(t, '/en/');
  await page.click('[data-i18n="pricing.clubCardOpen"]');
  await page.waitForURL('**/club-card/?lang=en');
  assert.equal(await page.getAttribute('html', 'lang'), 'en');
  await page.click('[data-card-lang=sr]');
  await page.reload();
  assert.equal(await page.getAttribute('html', 'lang'), 'sr');
  await page.click('#backToSiteBtn');
  await page.waitForURL('**/sr/');
  await page.click('.header-controls [data-lang=ru]');
  assert.equal(new URL(page.url()).pathname, '/');
  assert.equal(await page.getAttribute('html', 'lang'), 'ru');
  assert.equal(await page.getAttribute('[data-i18n="pricing.clubCardOpen"]', 'href'), '/club-card/?lang=ru');
});

test('Services, filters, schedule, FAQ, discount and persisted currency', async t => {
  const page = await openPage(t, '/');
  await page.click('[data-jump-service=hotel]');
  assert.equal(await page.locator(':focus').getAttribute('data-service-tab'), 'hotel');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator(':focus').getAttribute('data-service-tab'), 'mobile');
  for (const [id, file] of [['groups', 'plyusha'], ['hotel', 'mini-hotel'], ['mobile', 'shepherd']]) {
    await page.click(`[data-service-tab="${id}"]`);
    assert.equal(await page.getAttribute('#serviceTabs [aria-selected=true]', 'data-service-tab'), id);
    const src = await page.locator('#serviceImage').evaluate(async img => {
      await img.decode();
      return img.currentSrc;
    });
    assert.ok(src.includes(file), src);
  }
  await page.locator('.main-nav a[href="#instagram"]').press('Enter');
  const firstPost = await page.locator('.insta-card').first().elementHandle();
  for (const [key, count] of [['sport', 8], ['method', 8], ['all', 16]]) {
    await page.click(`[data-insta-filter="${key}"]`);
    assert.equal(await page.locator('.insta-card:visible').count(), count);
  }
  await page.click('[data-schedule-idx="1"]');
  assert.equal(await page.getAttribute('#hotelTimeline .is-active', 'data-schedule-idx'), '1');
  await page.locator('#faq').scrollIntoViewIfNeeded();
  await page.click('[data-faq-idx="1"]');
  assert.equal(await page.locator('.faq-answer:visible').count(), 1);
  await page.click('[data-faq-idx="1"]');
  assert.equal(await page.locator('.faq-answer:visible').count(), 0);
  await page.selectOption('#pricingHotelTier [data-hotel-tier]', 'second');
  assert.match(await page.textContent('.price-card:last-child .price-main'), /1\s900 RSD/);
  assert.equal(await page.inputValue('#hotelCalendarCard [data-hotel-tier]'), 'second');
  await page.selectOption('#pricingHotelTier [data-hotel-tier]', 'repeat');
  assert.match(await page.textContent('.price-card:last-child .price-main'), /1\s800 RSD/);
  await page.click('#pricing [data-currency=EUR]');
  assert.ok((await page.locator('#heroFunnels [data-funnel-price]').allTextContents()).every(text => text.includes('€')));
  assert.match(await page.textContent('#servicePriceNote'), /26 €/);
  assert.match(await page.textContent('.price-card:last-child .price-main'), /15 €/);
  assert.equal(await page.locator('[data-currency=EUR].is-active').count(), 3);
  assert.ok(await firstPost.evaluate(el => el.isConnected));
  await page.reload();
  assert.match(await page.textContent('#servicePriceNote'), /26 €/);
});

test('Booking keeps user input and generates the same message for each messenger', async t => {
  const page = await openPage(t, '/');
  assert.ok(await page.isHidden('#quizBackBtn'));
  await page.click('[data-price-cta=hotel]');
  await page.locator('[data-quiz-opt]').last().click();
  const field = await page.locator('#quizDogInput').elementHandle();
  await field.fill('Тай & "Плюша"');
  await page.locator('[data-task-chip]').first().click();
  assert.ok(await field.evaluate(el => el.isConnected));
  assert.equal(await page.locator('[data-task-chip][aria-pressed=true]').count(), 1);
  await page.click('.header-controls [data-currency=EUR]');
  assert.ok(await field.evaluate(el => el.isConnected));
  await page.click('#quizNextBtn');
  await page.fill('#quizNameInput', 'Аня <Тест>');
  await page.fill('#quizNoteInput', '10:00 + #1 ' + 'x'.repeat(100));
  const preview = await page.textContent('#quizMsgPreview');
  for (const part of ['Мини-гостиница', 'Тай & "Плюша"', 'Аня <Тест>', '10:00 + #1']) {
    assert.ok(preview.includes(part));
  }
  const links = await page.locator('[data-msg-channel]').evaluateAll(nodes => nodes.map(a => a.href));
  assert.equal(links.length, 3);
  for (const href of links) assert.equal(new URL(href).searchParams.get('text'), preview);
  await checkWidths(page);
  await page.click('#quizBackBtn');
  assert.equal(await page.inputValue('#quizDogInput'), 'Тай & "Плюша"');
  await page.click('#quizNextBtn');
  await page.click('#quizNextBtn');
  assert.ok(await page.isHidden('#quizBackBtn'));
});

test('Only explicit submission sends contact data, retries use one ID', async t => {
  const page = await openPage(t, '/en/', { viewport: { width: 360, height: 800 } });
  await page.evaluate(() => {
    window.testEvents = [];
    window.LVTracking = { trackEvent: (name, payload) => window.testEvents.push({ name, payload }) };
  });
  const requests = [];
  await page.route('**/api/booking', async route => {
    requests.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: requests.length > 1 } });
  });
  for (let step = 0; step < 3; step++) await page.click('#quizNextBtn');
  const send = page.locator('#quizSubmit button');
  const status = page.locator('#quizSubmit [role=status]');
  await page.fill('#quizNameInput', 'Test');
  await page.fill('#quizContact', 'abc');
  await send.click();
  assert.match(await status.textContent(), /Enter your name/);
  await page.fill('#quizContact', '@test_booking');
  assert.equal(requests.length, 0);
  assert.ok(!(await page.textContent('#quizMsgPreview')).includes('@test_booking'));
  await send.click();
  await status.filter({ hasText: 'could not confirm' }).waitFor();
  assert.equal(await page.evaluate(() => window.testEvents.filter(e => e.name === 'generate_lead').length), 0);
  assert.equal(await page.locator('[data-msg-channel]').count(), 3);
  await send.click();
  await status.filter({ hasText: 'Inquiry received' }).waitFor();
  assert.equal(requests.length, 2);
  assert.deepEqual(requests[0], requests[1]);
  assert.equal(requests[0].contact, '@test_booking');
  const leads = await page.evaluate(() => window.testEvents.filter(e => e.name === 'generate_lead'));
  assert.equal(leads.length, 1);
  assert.deepEqual(Object.keys(leads[0].payload).sort(), ['lang', 'location', 'service']);
  assert.ok(await send.isDisabled());
  await page.click('#quizBackBtn');
  await page.click('#quizNextBtn');
  assert.ok(await send.isDisabled());
  await page.fill('#quizNoteInput', 'New note');
  assert.ok(await send.isEnabled());
  await checkWidths(page);
});

test('Mobile club card switches languages, changes QR and exports all PNGs', async t => {
  const page = await openPage(t, '/club-card/');
  const { SITE_CONFIG: config } = await import('../config.js');
  const targets = {
    site: new URL(config.siteUrl).origin,
    telegram: 'https://t.me/' + config.telegramUsername,
    group: config.telegramGroupUrl,
    instagram: config.instagramUrl,
  };
  await checkWidths(page);
  for (const lang of ['sr', 'en', 'ru']) {
    await page.click(`[data-card-lang=${lang}]`);
    assert.equal(await page.getAttribute('html', 'lang'), lang);
    assert.ok((await page.textContent('[data-qr=site]')).includes(new URL(targets.site).host));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
  }
  await page.fill('#ownerInput', 'Анна');
  await page.fill('#dogInput', 'Тай');
  await page.fill('#cardNoInput', 'LV-042');
  for (const [id, url] of Object.entries(targets)) {
    await page.click(`[data-qr=${id}]`);
    const pixels = await page.locator('#backCanvas').evaluate(canvas => {
      const { data } = canvas.getContext('2d').getImageData(650, 82, 296, 296);
      return Array.from(data);
    });
    const code = jsQR(Uint8ClampedArray.from(pixels), 296, 296);
    assert.equal(code?.data, url, 'QR destination for ' + id);
    assert.equal(await page.textContent('#activeQrUrlBadge'), url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, ''));
  }
  for (const [side, width, height] of [['Front', 1011, 638], ['Back', 1011, 638], ['Both', 1107, 1420]]) {
    const [download] = await Promise.all([
      page.waitForEvent('download'), page.click(`#download${side}Btn`),
    ]);
    assert.ok(download.suggestedFilename().includes('LV-042'));
    const png = await fs.readFile(await download.path());
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [width, height]);
  }
});

test('Printed loyalty card uses changed tariffs and discounts rather than stale hard-coded prices', async t => {
  const configSource = await fs.readFile(path.join(__dirname, '..', 'config.js'), 'utf8');
  const changed = configSource.replace('hotelDay: 2000', 'hotelDay: 2500')
    .replace('hotelDiscounts: { second: 5, repeat: 10 }', 'hotelDiscounts: { second: 6, repeat: 12 }');
  const page = await openPage(t, '/club-card/?lang=en', {}, async page => {
    await page.route('**/config.js', route => route.fulfill({ contentType: 'text/javascript', body: changed }));
    await page.addInitScript(() => {
      window.drawnCardText = [];
      const original = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
        window.drawnCardText.push(String(text));
        return original.call(this, text, ...args);
      };
    });
  });
  await page.waitForFunction(() => window.drawnCardText.some(text => text.includes('2,200 RSD')));
  const rendered = (await page.evaluate(() => window.drawnCardText)).join(' ');
  assert.match(await page.textContent('#studioTitle'), /6% \/ 12%/);
  assert.match(rendered, /2,500 RSD/);
  assert.match(rendered, /2,350 RSD/);
  assert.match(rendered, /2,200 RSD/);
  assert.match(rendered, /−12%/);
});

test('Boarding calendar selects dates, calculates nights/cost and syncs to booking & messengers (RU/SR/EN)', async t => {
  for (const [lang, route, nightsText, fieldLabel] of [
    ['ru', '/', '5 ночей', 'Даты передержки'],
    ['sr', '/sr/', '5 noći', 'Datumi pansiona'],
    ['en', '/en/', '5 nights', 'Boarding dates'],
  ]) {
    const page = await openPage(t, route);
    // Navigate to next month so day 10 and day 15 are always valid future dates
    await page.click('#hotelCalendarCard [data-cal-nav="1"]');
    const days = page.locator('#hotelCalendarCard [data-cal-date]:not([disabled])');
    const day10 = days.nth(9);
    const day15 = days.nth(14);
    const iso10 = await day10.getAttribute('data-cal-date');
    const iso15 = await day15.getAttribute('data-cal-date');
    await day10.click();
    await day15.click();

    const summaryText = await page.textContent('#hotelCalendarCard .cal-summary');
    assert.ok(summaryText.includes(nightsText), `Expected "${nightsText}" in ${lang} summary: ${summaryText}`);
    assert.match(summaryText, /10[\s.,]000 RSD/);
    await page.selectOption('#hotelCalendarCard [data-hotel-tier]', 'second');
    assert.match(await page.textContent('#hotelCalendarCard .cal-summary'), /9[\s.,]500 RSD/);
    assert.equal(await page.inputValue('#pricingHotelTier [data-hotel-tier]'), 'second');

    // Check responsive overflow at 320px and 1440px on hotel calendar
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width,
        `Hotel calendar overflow on ${route} at ${width}px`);
    }

    // Book selected dates -> jumps to quiz step 2 with hotel service selected
    await page.click('#hotelCalendarCard [data-cal-book]');
    await page.locator('[data-quiz-opt]').last().click(); // step 2 -> step 3
    // Quiz calendar should be visible on step 3 with the same selected dates
    assert.ok(await page.isVisible('#quizCalendarWrap'));
    assert.equal(await page.inputValue('#quizCalendarWrap [data-hotel-tier]'), 'second');
    await page.selectOption('#quizCalendarWrap [data-hotel-tier]', 'repeat');
    assert.match(await page.textContent('#quizCalendarWrap .cal-summary'), /9[\s.,]000 RSD/);
    assert.equal(await page.locator('#quizCalendarWrap [data-cal-date].is-start').getAttribute('data-cal-date'), iso10);
    assert.equal(await page.locator('#quizCalendarWrap [data-cal-date].is-end').getAttribute('data-cal-date'), iso15);

    // Check responsive overflow at 320px and 1440px on quiz calendar
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width,
        `Quiz calendar overflow on ${route} at ${width}px`);
    }

    // Proceed to step 4 and verify dates appear in preview and all messenger links
    await page.click('#quizNextBtn');
    const preview = await page.textContent('#quizMsgPreview');
    assert.ok(preview.includes(fieldLabel), `Expected "${fieldLabel}" in ${lang} preview`);
    assert.ok(preview.includes(nightsText), `Expected "${nightsText}" in ${lang} preview`);
    assert.match(preview, /9[\s.,]000 RSD/);
    const links = await page.locator('[data-msg-channel]').evaluateAll(nodes => nodes.map(a => a.href));
    assert.equal(links.length, 3);
    for (const href of links) {
      assert.equal(new URL(href).searchParams.get('text'), preview);
    }
    if (lang === 'en') {
      await page.fill('#quizNameInput', 'Test');
      await page.fill('#quizContact', '@test_booking');
      await page.fill('#quizNoteInput', 'n'.repeat(1000));
      await page.click('#quizSubmit button');
      assert.match(await page.textContent('#quizSubmit [role=status]'), /Shorten your note/);
    }
  }
});

test('Gallery and menu controls fit short screens and return keyboard focus', async t => {
  const page = await openPage(t, '/en/', {
    viewport: { width: 800, height: 360 },
    reducedMotion: 'reduce',
  });
  const menu = page.locator('#mobileMenuToggle');
  await menu.click();
  const drawer = page.locator('#mobileDrawer');
  assert.ok(await drawer.evaluate(el => el.getBoundingClientRect().bottom <= innerHeight + 1));
  await page.keyboard.press('Escape');
  assert.equal(await menu.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator(':focus').getAttribute('id'), 'mobileMenuToggle');
  await menu.click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await drawer.waitFor({ state: 'hidden' });
  await page.route('**/*.mp4', route => route.fulfill({ contentType: 'video/mp4', body: 'invalid video' }));
  for (const [width, height] of [[320, 568], [800, 360]]) {
    await page.setViewportSize({ width, height });
    await page.click('#watchSession');
    await page.locator('.viewer-fallback').waitFor();
    assert.match(await page.getAttribute('#viewerLink', 'href'), /^https:\/\//);
    const controls = page.locator('#mediaViewer :is(#viewerClose, #viewerPrev, #viewerNext, #viewerLink)');
    assert.equal(await controls.count(), 4);
    assert.ok(await controls.evaluateAll(items => items.every(el => {
      const { left, right, top, bottom } = el.getBoundingClientRect();
      return left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight;
    })));
    await page.keyboard.press('Escape');
    assert.equal(await page.locator(':focus').getAttribute('id'), 'watchSession');
  }
});

test('Changing the language preserves a draft and omits boarding dates for other services', async t => {
  const page = await openPage(t, '/en/');
  const submissions = [];
  await page.route('**/api/booking', async route => {
    submissions.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: true } });
  });
  await page.click('#hotelCalendarCard [data-cal-nav="1"]');
  const dates = page.locator('#hotelCalendarCard [data-cal-date]:not([disabled])');
  await dates.nth(1).press('Enter');
  assert.ok(await dates.nth(1).evaluate(el => el === document.activeElement));
  await dates.nth(3).click();
  await page.setViewportSize({ width: 320, height: 568 });
  const clearDates = page.locator('#hotelCalendarCard [data-cal-clear]');
  await clearDates.scrollIntoViewIfNeeded();
  await clearDates.press('Enter');
  await page.waitForFunction(() => {
    const active = document.activeElement;
    const { top, bottom } = active.getBoundingClientRect();
    return active.matches('#hotelCalendarCard [data-cal-date]') &&
      top >= document.querySelector('.site-header').getBoundingClientRect().bottom && bottom <= innerHeight;
  });
  await dates.nth(1).click();
  await dates.nth(3).click();
  await page.setViewportSize({ width: 1440, height: 900 });

  await page.click('[data-price-cta=mobile]');
  await page.locator('[data-quiz-opt]').first().click();
  await page.fill('#quizDogInput', 'Dog test');
  await page.locator('[data-task-chip]').first().click();
  await page.click('#quizNextBtn');
  await page.fill('#quizNameInput', 'Draft test');
  await page.fill('#quizNoteInput', 'Note test');
  await page.fill('#quizContact', '@test_booking');
  await page.click('.header-controls [data-lang=sr]');
  assert.equal(await page.inputValue('#quizNameInput'), 'Draft test');
  assert.equal(await page.inputValue('#quizContact'), '@test_booking');
  assert.match(await page.textContent('#quizMsgPreview'), /Dog test/);
  assert.doesNotMatch(await page.textContent('#quizMsgPreview'), /Datumi pansiona/);
  await page.click('#quizSubmit button');
  await page.waitForFunction(() => document.querySelector('#quizSubmit button').disabled);
  assert.equal(submissions.length, 1);
  assert.equal(submissions[0].note, 'Note test');
  assert.equal(submissions[0].tasks.length, 1);
  assert.equal(submissions[0].lang, 'sr');
});
