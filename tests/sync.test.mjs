import { test } from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SITE_CONFIG } from '../config.js';
import { syncSite } from './site-files.mjs';

const root = new URL('../', import.meta.url);
const files = ['index.html', 'sr/index.html', 'en/index.html', 'robots.txt', 'sitemap.xml'];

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
