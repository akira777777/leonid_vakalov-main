import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { createTestHarness } from 'wrangler';
import { TRANSLATIONS } from '../i18n.js';

const root = new URL('../', import.meta.url);
const configPath = new URL('wrangler.jsonc', root);
const site = 'https://leonidvakalov.site';
const database = 'https://trainer-database.example.test';
const accessIssuer = 'https://demo.cloudflareaccess.com';
const accessAudience = 'synthetic-access-audience';
const cases = [];
const calls = [];
const testToken = 'synthetic-access-token';
const cookie = `__Host-lv_trainer=${testToken}`;
const uuid = 'dd903792-d34c-475e-ae3d-c87ac9221db1';
let limited = false;
let sessionActive = false;
let maintenance;
let preview;
let release;

async function syntheticSupabase(url, request) {
  const route = new URL(url).pathname;
  const body = await request.text();
  calls.push({ route, headers: Object.fromEntries(request.headers), data: body ? JSON.parse(body) : null });
  const responses = {
    '/rest/v1/rpc/submit_booking': limited ? 'limited' : 'received',
    '/rest/v1/rpc/claim_booking_notifications': { count: 0, token: uuid },
    '/rest/v1/rpc/trainer_login': 'trainer@example.test',
    '/auth/v1/token': { access_token: testToken, expires_in: 3600, expires_at: 3000000000, user: { app_metadata: { lv_role: 'trainer' } } },
    '/rest/v1/rpc/trainer_access': sessionActive,
    '/rest/v1/booking_requests': [{ id: uuid }],
    '/rest/v1/clients': [],
    '/rest/v1/dogs': [],
  };
  if (route === '/auth/v1/token') sessionActive = true;
  if (route === '/auth/v1/logout') {
    sessionActive = false;
    return new Response(null, { status: 204 });
  }
  const result = responses[route];
  return Response.json(result ?? {}, { status: result === undefined ? 404 : 200 });
}

async function worker(options) {
  const instance = createTestHarness({ workers: [{
    configPath,
    ...options,
    secrets: {
      SUPABASE_URL: database,
      SUPABASE_SECRET_KEY: 'synthetic-server-key',
      SUPABASE_PUBLISHABLE_KEY: 'synthetic-public-key',
      CRON_SECRET: 'synthetic-cron-secret',
      TELEGRAM_BOT_TOKEN: 'synthetic-bot-token',
      TELEGRAM_CHAT_ID: 'synthetic-chat-id',
      CF_ACCESS_TEAM_DOMAIN: accessIssuer,
      CF_ACCESS_AUDIENCE: accessAudience,
    },
  }] });
  cases.push(instance);
  await instance.listen();
  return instance;
}

before(async () => {
  maintenance = await worker();
  preview = await worker({ env: 'preview' });
  release = await worker({ vars: { SITE_MODE: 'release' } });
});

after(async () => {
  await Promise.all(cases.map(instance => instance.close()));
});

function post(instance, path, data, headers = {}) {
  return instance.fetch(site + path, { method: 'POST', headers: { Origin: site, 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(data) });
}

test('maintenance serves all three languages, pauses bookings and keeps trainer authentication', async () => {
  for (const path of ['/', '/en/', '/sr/', '/club-card/', '/app.js', '/assets/practice/pitch-1.mp4']) {
    const response = await maintenance.fetch(site + path);
    assert.equal(response.status, 503);
    assert.equal(response.headers.get('Retry-After'), '3600');
    assert.match(response.headers.get('Cache-Control'), /no-store/);
    const html = await response.text();
    for (const lang of ['ru', 'sr-Latn', 'en']) assert.match(html, new RegExp(`<section[^>]*lang="${lang}"`));
    assert.match(html, /https:\/\/t\.me\/Leonic66/);
  }
  const previous = calls.length;
  const booking = await post(maintenance, '/api/booking', {});
  assert.equal(booking.status, 503);
  assert.deepEqual(await booking.json(), { ok: false });
  assert.equal((await maintenance.fetch(site + '/api/notify')).status, 503);
  assert.equal(calls.length, previous);
  const admin = await maintenance.fetch(site + '/admin/');
  assert.equal(admin.status, 200);
  assert.match(admin.headers.get('Cache-Control'), /no-store/);
  assert.match(admin.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
  for (const path of ['/admin/admin.js', '/admin/admin.css', '/booking.js', '/fonts.css', '/assets/favicon.svg',
    '/assets/fonts/manrope-cyrillic-wght-normal.woff2', '/assets/real/leonid-doberman.avif',
    '/assets/real/leonid-tug-doberman-640.avif']) {
    const dependency = await maintenance.fetch(site + path);
    assert.equal(dependency.status, 200, path);
    assert.match(dependency.headers.get('Cache-Control'), /no-store/);
    await dependency.body?.cancel();
  }
  const protectedResult = await post(maintenance, '/api/trainer', { action: 'load' });
  assert.equal(protectedResult.status, 401);
  assert.match(protectedResult.headers.get('Set-Cookie'), /HttpOnly; Secure; SameSite=Strict; Max-Age=0/);
});

test('preview requires a valid Cloudflare Access token for HTML, assets and API', async t => {
  const origin = 'https://preview.leonidvakalov.site';
  for (const path of ['/', '/assets/favicon.svg', '/admin/', '/api/trainer']) {
    const response = await preview.fetch(origin + path);
    assert.equal(response.status, 403);
    assert.match(response.headers.get('Cache-Control'), /no-store/);
    assert.match(response.headers.get('X-Robots-Tag'), /noindex/);
  }
  const response = await preview.fetch(origin + '/', { headers: { 'Cf-Access-Jwt-Assertion': 'invalid-assertion' } });
  assert.equal(response.status, 403);

  const { publicKey, privateKey } = await generateKeyPair('RS256', { extractable: true });
  const key = { ...await exportJWK(publicKey), kid: 'preview-test-key', alg: 'RS256' };
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (input, options) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    if (url.href === `${accessIssuer}/cdn-cgi/access/certs`) return Promise.resolve(Response.json({ keys: [key] }));
    return realFetch(input, options);
  });
  const token = (audience, expiry) => new SignJWT({})
    .setProtectedHeader({ alg: 'RS256', kid: key.kid }).setIssuer(accessIssuer)
    .setAudience(audience).setExpirationTime(expiry).sign(privateKey);
  for (const [audience, expiry, status] of [[accessAudience, '5m', 200],
    ['another-application', '5m', 403], [accessAudience, 1, 403]]) {
    const result = await preview.fetch(origin + '/', { headers: { 'Cf-Access-Jwt-Assertion': await token(audience, expiry) } });
    assert.equal(result.status, status);
    assert.match(result.headers.get('Cache-Control'), /no-store/);
    await result.body?.cancel();
  }
});

test('release serves only intended paths and redirects older public URLs directly', async () => {
  for (const path of ['/', '/assets/favicon.svg', '/robots.txt', '/sitemap.xml']) {
    const response = await release.fetch(site + path);
    assert.equal(response.status, 200, path);
    assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
    await response.body?.cancel();
  }
  for (const path of ['/en/', '/sr/', '/club-card/']) {
    const old = await release.fetch(site + path, { redirect: 'manual' });
    assert.equal(old.status, 301, path);
    assert.equal(old.headers.get('Location'), site + '/');
  }
  for (const path of ['/README.md', '/package.json', '/api/trainer.mjs', '/cloudflare/worker.mjs',
    '/supabase/migrations/202612230002_trainer.sql', '/tests/site.test.cjs', '/maintenance/']) {
    assert.equal((await release.fetch(site + path, { redirect: 'manual' })).status, 404, path);
  }
  for (const host of ['www.leonidvakalov.site', 'leonidvakalov.cloud', 'www.leonidvakalov.cloud']) {
    const location = '/sr/?lang=sr&next=https%3A%2F%2Fexample.test';
    const result = await release.fetch(`https://${host}${location}`, { redirect: 'manual' });
    assert.equal(result.status, 301);
    assert.equal(result.headers.get('Location'), site + location);
  }
});

test('release routes booking, trainer sessions and notify through the existing API contracts', async t => {
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (input, options) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    return url.origin === database ? syntheticSupabase(url, options) : realFetch(input, options);
  });
  const [service, location] = TRANSLATIONS.ru.quiz.steps;
  const data = { id: uuid, lang: 'ru', service: service.options[0].value, location: location.options[0].value,
    name: 'Synthetic client', contact: '@synthetic_client', dog: '', note: '', tasks: [] };
  const booking = await post(release, '/api/booking', data);
  assert.equal(booking.status, 200, `Synthetic upstream calls: ${calls.length}`);
  assert.deepEqual(await booking.json(), { ok: true });
  assert.match(booking.headers.get('Cache-Control'), /no-store/);
  assert.deepEqual(calls.at(-1).data, { payload: data });
  limited = true;
  assert.equal((await post(release, '/api/booking', data)).status, 429);
  const previous = calls.length;
  assert.equal((await post(release, '/api/booking', data, { Origin: 'https://example.test' })).status, 403);
  assert.equal(calls.length, previous);

  const login = await post(release, '/api/trainer', { action: 'login', password: 'synthetic-test-password' });
  assert.equal(login.status, 200);
  assert.equal(calls.find(call => call.route === '/rest/v1/rpc/trainer_login').headers.apikey, 'synthetic-server-key');
  assert.match(login.headers.get('Set-Cookie'), /HttpOnly; Secure; SameSite=Strict/);
  const load = await post(release, '/api/trainer', { action: 'load' }, { Cookie: cookie });
  assert.equal(load.status, 200);
  assert.deepEqual(await load.json(), { bookings: [{ id: uuid }], clients: [], dogs: [] });
  const read = calls.find(call => call.route === '/rest/v1/booking_requests');
  assert.equal(read.headers.apikey, 'synthetic-public-key');
  assert.equal(read.headers.authorization, `Bearer ${testToken}`);
  const logout = await post(release, '/api/trainer', { action: 'logout' }, { Cookie: cookie });
  assert.equal(logout.status, 200);
  assert.match(logout.headers.get('Set-Cookie'), /Max-Age=0/);
  assert.equal((await post(release, '/api/trainer', { action: 'load' }, { Cookie: cookie })).status, 401);

  const path = site + '/api/notify';
  assert.equal((await release.fetch(path)).status, 401);
  const notify = await release.fetch(path, { headers: { Authorization: 'Bearer synthetic-cron-secret' } });
  assert.equal(notify.status, 200);
  assert.match(notify.headers.get('Cache-Control'), /no-store/);
  assert.deepEqual(await notify.json(), { ok: true, sent: 0 });
});

test('MP4 responses contain the requested byte slices and honor validators', async () => {
  const path = '/assets/practice/pitch-1.mp4';
  const source = await readFile(new URL(path.slice(1), root));
  const url = site + path;
  const head = await release.fetch(url, { method: 'HEAD', headers: { Range: 'bytes=0-63' } });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get('Content-Length'), String(source.length));
  assert.equal(head.headers.get('Accept-Ranges'), 'bytes');
  const etag = head.headers.get('ETag');
  assert.ok(etag);
  for (const [range, from, to] of [
    ['bytes=0-63', 0, 63], ['bytes=2100000-2100127', 2100000, 2100127],
    ['bytes=-30', source.length - 30, source.length - 1], ['bytes=4900000-', 4900000, source.length - 1],
  ]) {
    const response = await release.fetch(url, { headers: { Range: range, 'If-Range': etag } });
    assert.equal(response.status, 206);
    assert.equal(response.headers.get('Content-Type'), 'video/mp4');
    assert.equal(response.headers.get('Content-Range'), `bytes ${from}-${to}/${source.length}`);
    assert.equal(response.headers.get('Content-Length'), String(to + 1 - from));
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), source.subarray(from, to + 1));
  }
  const unsatisfiable = await release.fetch(url, { headers: { Range: `bytes=${source.length}-` } });
  assert.equal(unsatisfiable.status, 416);
  assert.equal(unsatisfiable.headers.get('Content-Range'), `bytes */${source.length}`);
  const stale = await release.fetch(url, { headers: { Range: 'bytes=0-63', 'If-Range': '"old"' } });
  assert.equal(stale.status, 200);
  await stale.body.cancel();
  assert.equal((await release.fetch(url, { headers: { Range: 'bytes=0-63', 'If-None-Match': etag } })).status, 304);
});
