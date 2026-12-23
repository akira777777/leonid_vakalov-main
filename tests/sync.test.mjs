import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE_CONFIG } from '../config.js';
import { getTranslations } from '../i18n.js';
import { hotelRate } from '../pricing.js';
import { syncSite } from './site-files.mjs';

const root = new URL('../', import.meta.url);
const files = ['index.html', 'sr/index.html', 'en/index.html', 'robots.txt', 'sitemap.xml', 'club-card/index.html'];

async function fixture(t) {
  const temp = await mkdtemp(join(tmpdir(), 'lv-site-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const dir = pathToFileURL(temp + sep);
  for (const folder of ['sr', 'en', 'club-card']) await mkdir(new URL(folder, dir));
  for (const file of files) await copyFile(new URL(file, root), new URL(file, dir));
  return dir;
}

test('Page metadata, sitemap, robots and QR codes match config.js', async () => {
  const stale = await syncSite(root, SITE_CONFIG);
  assert.deepEqual(stale, [], 'Run npm run sync to update ' + stale.join(', '));
  const cover = await readFile(new URL('assets/real/og-cover.jpg', root));
  assert.ok(cover.length > 0);
});

test('Domain migration updates all languages, preserves content and is repeatable', async t => {
  const dir = await fixture(t);
  const config = { ...SITE_CONFIG, siteUrl: 'https://migration.example.test/' };
  const read = file => readFile(new URL(file, dir), 'utf8');
  const before = await read('en/index.html');
  const expected = [...files, 'club-card/qr-matrices.js'];
  assert.deepEqual(await syncSite(dir, config), expected);
  assert.equal(await read('en/index.html'), before);
  assert.deepEqual(await syncSite(dir, config, true), expected);
  for (const path of ['', 'sr/', 'en/']) {
    const html = await read(path + 'index.html');
    assert.ok(html.includes('rel="canonical" href="' + config.siteUrl + path + '"'));
    const original = await readFile(new URL(path + 'index.html', root), 'utf8');
    assert.equal(html.slice(html.indexOf('<body')), original.slice(original.indexOf('<body')));
    assert.ok((await read('sitemap.xml')).includes('<loc>' + config.siteUrl + path + '</loc>'));
  }
  assert.ok((await read('robots.txt')).includes('Sitemap: ' + config.siteUrl + 'sitemap.xml'));
  assert.ok((await read('club-card/qr-matrices.js')).includes('"url": "https://migration.example.test"'));
  assert.deepEqual(await syncSite(dir, config, true), []);
});

test('Invalid domains or missing tags stop the update before any write', async t => {
  const dir = await fixture(t);
  for (const siteUrl of ['http://example.test', 'https://example.test/path', 'https://example.test?x']) {
    await assert.rejects(syncSite(dir, { ...SITE_CONFIG, siteUrl }, true), /siteUrl/);
  }
  const main = new URL('index.html', dir);
  const before = await readFile(main, 'utf8');
  const en = new URL('en/index.html', dir);
  await writeFile(en, (await readFile(en, 'utf8')).replace('rel="canonical"', 'rel="other"'));
  await assert.rejects(syncSite(dir, { ...SITE_CONFIG, siteUrl: 'https://changed.example.test' }, true), /en\/index.html.*canonical/);
  assert.equal(await readFile(main, 'utf8'), before);
});

test('Changing tariffs updates localized copy, SEO offers and discounts consistently', async t => {
  const dir = await fixture(t);
  const config = { ...SITE_CONFIG, prices: { singleSession: 3500, basePack5: 16000, groupSingle: 1200, hotelDay: 2500 },
    hotelDiscounts: { second: 6, repeat: 12 } };
  const copy = getTranslations(config);
  assert.equal(hotelRate('second', config), 2350);
  assert.equal(hotelRate('repeat', config), 2200);
  assert.match(copy.en.quiz.steps[0].options[0].desc, /3,500 RSD.*16,000 RSD/);
  assert.match(copy.en.faq.items[0].a, /3,200 RSD/);
  assert.match(copy.en.pricing.clubBannerText, /6%.*2,350 RSD.*12%.*2,200 RSD/);
  await syncSite(dir, config, true);
  for (const file of ['index.html', 'en/index.html', 'sr/index.html']) {
    const html = await readFile(new URL(file, dir), 'utf8');
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const business = data['@graph'].find(item => item['@type'] === 'LocalBusiness');
    assert.equal(business.priceRange, '1200 - 16000 RSD');
    assert.deepEqual(Object.fromEntries(business.hasOfferCatalog.itemListElement.map(offer => [offer.identifier, Number(offer.price)])), config.prices);
    assert.match(html, /3[ ,. ]500 RSD/);
    assert.match(html, /16[ ,. ]000 RSD/);
    assert.match(html, /6%.*12%/);
  }
  const card = await readFile(new URL('club-card/index.html', dir), 'utf8');
  assert.match(card, /−6% \/ −12%/);
  assert.deepEqual(await syncSite(dir, config, true), []);
  await assert.rejects(syncSite(dir, { ...config, prices: { ...config.prices, hotelDay: -1 } }, true), /Invalid price/);
});
