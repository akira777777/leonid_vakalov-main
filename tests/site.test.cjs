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

test('Disabled analytics does not persist attribution and keeps campaign parameters', async t => {
  const page = await openPage(t, '/?utm_source=campaign#about');
  assert.deepEqual(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)]
    .filter(key => key.startsWith('lv_utm_'))), []);
  const url = new URL(page.url());
  assert.equal(url.pathname, '/');
  assert.equal(url.searchParams.get('utm_source'), 'campaign');
  assert.equal(url.hash, '#about');
});

test('The site is Russian-only without prices, currency switch or boarding', async t => {
  const page = await openPage(t, '/');
  assert.equal(await page.getAttribute('html', 'lang'), 'ru');
  for (const selector of ['[data-lang]', '[data-currency]', '.price-card', '#pricing', '#mini-hotel', '#hotelCalendarCard']) {
    assert.equal(await page.locator(selector).count(), 0, selector);
  }
  await page.locator('#faq').scrollIntoViewIfNeeded();
  assert.doesNotMatch(await page.locator('body').innerText(), /RSD|EUR|€|гостиниц|hotel/i);
  assert.equal(await page.locator('link[rel=alternate][hreflang=sr], link[rel=alternate][hreflang=en]').count(), 0);
  for (const old of ['/sr/', '/en/', '/club-card/']) {
    const response = await page.request.get('http://localhost' + old).catch(() => null);
    assert.ok(!response || !response.ok(), old);
  }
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

test('Translations, photos, contacts and responsive layout', async t => {
  const page = await openPage(t, '/');
  assert.equal(await page.getAttribute('html', 'lang'), 'ru');
  assert.ok((await page.getAttribute('#heroDirectMessengerBtn', 'href')).includes('t.me'));
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('[data-i18n]')]
    .filter(el => !el.textContent.trim()).map(el => el.dataset.i18n)), []);
  await page.locator('.main-nav a[href="#instagram"]').press('Enter');
  await page.locator('.insta-card').first().waitFor();
  assert.equal(await page.locator('.insta-card').count(), 16);
  assert.equal(await page.locator('#heroFunnels .funnel-card').count(), 2);
  assert.doesNotMatch(await page.locator('#heroFunnels').innerText(), /undefined|RSD|€/);
  const images = await page.evaluate(() => Promise.all([...document.images].map(async img => {
    img.loading = 'eager';
    await img.decode();
    return img.currentSrc;
  })));
  assert.ok(images.length > 0);
  assert.ok(images.every(src => src.endsWith('.avif')));
  await checkWidths(page);
  await page.click('#mobileMenuToggle');
  assert.ok(await page.isVisible('#mobileDrawer'));
  await page.click('#mobileDrawer a[href="#services"]');
  assert.ok(await page.isHidden('#mobileDrawer'));
});

test('High-density display loads the large hero and the first screen works without JS', async t => {
  const page = await openPage(t, '/', { deviceScaleFactor: 2, javaScriptEnabled: false });
  assert.match(await page.locator('.hero-photo-frame img').evaluate(img => img.currentSrc), /enhanced\.avif$/);
  assert.equal(await page.locator('.hero-copy').evaluate(el => getComputedStyle(el).opacity), '1');
  assert.match(await page.textContent('.hero-subtitle'), /собак/i);
  assert.ok(await page.locator('#booking .fallback-actions > a').isVisible());
  assert.ok(await page.locator('.header-controls').isHidden());
});

test('Reveal animations finish visible and are skipped with reduced motion', async t => {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    const page = await openPage(t, '/', { reducedMotion });
    // Lazy sections grow the page while scrolling, so re-measure until the bottom is reached.
    await page.evaluate(async () => {
      const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
      let last = -1;
      while (scrollY + innerHeight < document.documentElement.scrollHeight - 1 && scrollY !== last) {
        last = scrollY;
        scrollBy(0, 400);
        await wait(80);
      }
      await wait(1000);
    });
    await page.waitForFunction(() => [...document.querySelectorAll('.reveal')]
      .every(el => getComputedStyle(el).opacity === '1') && !document.querySelector('[style*="opacity"]'));
    assert.equal(await page.evaluate(() => document.documentElement.classList.contains('motion')), reducedMotion === 'no-preference');
  }
});

test('Services, filters and FAQ', async t => {
  const page = await openPage(t, '/');
  await page.click('[data-jump-service=groups]');
  assert.equal(await page.locator(':focus').getAttribute('data-service-tab'), 'groups');
  await page.keyboard.press('ArrowRight');
  assert.equal(await page.locator(':focus').getAttribute('data-service-tab'), 'mobile');
  for (const [id, file] of [['groups', 'plyusha'], ['mobile', 'shepherd']]) {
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
  await page.locator('#faq').scrollIntoViewIfNeeded();
  await page.click('[data-faq-idx="1"]');
  assert.equal(await page.locator('.faq-answer:visible').count(), 1);
  await page.click('[data-faq-idx="1"]');
  assert.equal(await page.locator('.faq-answer:visible').count(), 0);
  assert.ok(await firstPost.evaluate(el => el.isConnected));
});

test('Booking keeps user input and generates the same message for each messenger', async t => {
  const page = await openPage(t, '/');
  assert.ok(await page.isHidden('#quizBackBtn'));
  await page.click('[data-service-tab=groups]');
  await page.click('#serviceCtaBtn');
  await page.locator('[data-quiz-opt]').last().click();
  const field = await page.locator('#quizDogInput').elementHandle();
  await field.fill('Тай & "Плюша"');
  await page.locator('[data-task-chip]').first().click();
  assert.ok(await field.evaluate(el => el.isConnected));
  assert.equal(await page.locator('[data-task-chip][aria-pressed=true]').count(), 1);
  await page.click('#quizNextBtn');
  await page.fill('#quizNameInput', 'Аня <Тест>');
  await page.fill('#quizNoteInput', '10:00 + #1 ' + 'x'.repeat(100));
  const preview = await page.textContent('#quizMsgPreview');
  for (const part of ['Группы спортивного совершенствования', 'Тай & "Плюша"', 'Аня <Тест>', '10:00 + #1']) {
    assert.ok(preview.includes(part), part);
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
  const page = await openPage(t, '/', { viewport: { width: 360, height: 800 } });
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
  assert.match(await status.textContent(), /Укажите имя/);
  await page.fill('#quizContact', '@test_booking');
  assert.equal(requests.length, 0);
  assert.ok(!(await page.textContent('#quizMsgPreview')).includes('@test_booking'));
  await send.click();
  await status.filter({ hasText: 'Не удалось подтвердить' }).waitFor();
  assert.equal(await page.evaluate(() => window.testEvents.filter(e => e.name === 'generate_lead').length), 0);
  assert.equal(await page.locator('[data-msg-channel]').count(), 3);
  await send.click();
  await status.filter({ hasText: 'Заявка получена' }).waitFor();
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

test('Gallery and menu controls fit short screens and return keyboard focus', async t => {
  const page = await openPage(t, '/', {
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

test('A submitted booking carries the draft and no boarding dates', async t => {
  const page = await openPage(t, '/');
  const submissions = [];
  await page.route('**/api/booking', async route => {
    submissions.push(route.request().postDataJSON());
    await route.fulfill({ json: { ok: true } });
  });
  await page.click('[data-service-tab=mobile]');
  await page.click('#serviceCtaBtn');
  await page.locator('[data-quiz-opt]').first().click();
  await page.fill('#quizDogInput', 'Dog test');
  await page.locator('[data-task-chip]').first().click();
  await page.click('#quizNextBtn');
  await page.fill('#quizNameInput', 'Draft test');
  await page.fill('#quizNoteInput', 'Note test');
  await page.fill('#quizContact', '@test_booking');
  assert.match(await page.textContent('#quizMsgPreview'), /Dog test/);
  assert.doesNotMatch(await page.textContent('#quizMsgPreview'), /передержки/);
  await page.click('#quizSubmit button');
  await page.waitForFunction(() => document.querySelector('#quizSubmit button').disabled);
  assert.equal(submissions.length, 1);
  assert.equal(submissions[0].note, 'Note test');
  assert.equal(submissions[0].tasks.length, 1);
  assert.equal(submissions[0].lang, 'ru');
});
