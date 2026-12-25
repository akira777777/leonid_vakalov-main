import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE_CONFIG } from '../config.js';
import { TRANSLATIONS } from '../i18n.js';
import { syncSite } from './site-files.mjs';

const root = new URL('../', import.meta.url);
const files = ['index.html', 'robots.txt', 'sitemap.xml'];

async function fixture(t) {
  const temp = await mkdtemp(join(tmpdir(), 'lv-site-'));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const dir = pathToFileURL(temp + sep);
  for (const file of files) await copyFile(new URL(file, root), new URL(file, dir));
  return dir;
}

test('Page metadata, sitemap and robots match config.js', async () => {
  const stale = await syncSite(root, SITE_CONFIG);
  assert.deepEqual(stale, [], 'Run npm run sync to update ' + stale.join(', '));
  const cover = await readFile(new URL('assets/real/og-cover.jpg', root));
  assert.ok(cover.length > 0);
});

test('Domain migration updates the page, preserves content and is repeatable', async t => {
  const dir = await fixture(t);
  const config = { ...SITE_CONFIG, siteUrl: 'https://migration.example.test/' };
  const read = file => readFile(new URL(file, dir), 'utf8');
  assert.deepEqual(await syncSite(dir, config), files);
  assert.deepEqual(await syncSite(dir, config, true), files);
  const html = await read('index.html');
  assert.ok(html.includes('rel="canonical" href="' + config.siteUrl + '"'));
  const original = await readFile(new URL('index.html', root), 'utf8');
  assert.equal(html.slice(html.indexOf('<body')), original.slice(original.indexOf('<body')));
  assert.ok((await read('sitemap.xml')).includes('<loc>' + config.siteUrl + '</loc>'));
  assert.ok((await read('robots.txt')).includes('Sitemap: ' + config.siteUrl + 'sitemap.xml'));
  assert.deepEqual(await syncSite(dir, config, true), []);
});

test('Invalid domains or missing tags stop the update before any write', async t => {
  const dir = await fixture(t);
  for (const siteUrl of ['http://example.test', 'https://example.test/path', 'https://example.test?x']) {
    await assert.rejects(syncSite(dir, { ...SITE_CONFIG, siteUrl }, true), /siteUrl/);
  }
  const sitemap = new URL('sitemap.xml', dir);
  const before = await readFile(sitemap, 'utf8');
  const main = new URL('index.html', dir);
  await writeFile(main, (await readFile(main, 'utf8')).replace('rel="canonical"', 'rel="other"'));
  await assert.rejects(syncSite(dir, { ...SITE_CONFIG, siteUrl: 'https://changed.example.test' }, true), /index\.html.*canonical/);
  assert.equal(await readFile(sitemap, 'utf8'), before);
});

function structuredData(html) {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(match, 'JSON-LD');
  return JSON.parse(match[1]);
}

function faqPairs(html) {
  return structuredData(html)['@graph']
    .find(item => item['@type'] === 'FAQPage')
    .mainEntity
    .map(question => ({ q: question.name, a: question.acceptedAnswer.text }));
}

test('Page copy and FAQ markup match the Russian text and survive a domain sync', async t => {
  const html = await readFile(new URL('index.html', root), 'utf8');
  const ru = TRANSLATIONS.ru;
  const attr = pattern => {
    const match = html.match(pattern);
    assert.ok(match, String(pattern));
    return match[1];
  };
  assert.equal(attr(/<meta name="description" content="([^"]*)"/), ru.meta.description);
  assert.equal(attr(/<meta property="og:description" content="([^"]*)"/), ru.meta.description);
  assert.equal(attr(/<meta name="twitter:description" content="([^"]*)"/), ru.meta.description);
  assert.equal(attr(/<p class="hero-subtitle"[^>]*>([^<]*)</), ru.hero.subtitle);
  const expected = ru.faq.items.map(({ q, a }) => ({ q, a }));
  assert.deepEqual(faqPairs(html), expected);
  assert.equal(structuredData(html)['@graph'].find(item => item['@type'] === 'LocalBusiness').description, ru.meta.description);

  const dir = await fixture(t);
  await syncSite(dir, { ...SITE_CONFIG, siteUrl: 'https://migration.example.test/' }, true);
  const migrated = await readFile(new URL('index.html', dir), 'utf8');
  assert.deepEqual(faqPairs(migrated), expected);
  assert.equal(structuredData(migrated)['@graph'].find(item => item['@type'] === 'LocalBusiness').description, ru.meta.description);
});

test('The site is Russian-only and shows no prices or boarding service', async () => {
  assert.deepEqual(Object.keys(TRANSLATIONS), ['ru']);
  const html = await readFile(new URL('index.html', root), 'utf8');
  const copy = JSON.stringify(TRANSLATIONS);
  for (const text of [html, copy]) {
    assert.doesNotMatch(text, /RSD|EUR\b|priceRange|hasOfferCatalog|data-currency/);
    assert.doesNotMatch(text, /гостиниц|hotel|club-card/i);
  }
  assert.doesNotMatch(html, /hreflang="(?:sr|en)"|data-lang=/);
  assert.match(html, /<html lang="ru">/);
});
