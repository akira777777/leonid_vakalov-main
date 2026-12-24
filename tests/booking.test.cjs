const { test } = require('node:test');
const assert = require('node:assert/strict');

test('Booking API accepts only validated site submissions and handles Supabase errors', async t => {
  const { default: api } = await import('../api/booking.mjs');
  const { TRANSLATIONS } = await import('../i18n.js');
  const site = 'https://example.test';
  const post = (body, origin = site) => api.fetch(new Request(site + '/api/booking', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }));
  const data = {
    id: crypto.randomUUID(), name: 'Test', contact: '+381 00 123-4567',
    dog: '', note: '', status: 'closed',
  };
  const previous = process.env;
  process.env = { ...previous, SUPABASE_URL: 'https://example.test', SUPABASE_SECRET_KEY: 'test' };
  t.after(() => { process.env = previous; });
  let outcome = 'received';
  const backend = t.mock.method(globalThis, 'fetch', async () => Response.json(outcome));
  assert.equal((await api.fetch(new Request(site))).status, 405);
  assert.equal((await post(data, 'https://other.test')).status, 403);
  for (const [lang, translation] of Object.entries(TRANSLATIONS)) {
    const [service, location, dog] = translation.quiz.steps;
    Object.assign(data, {
      lang, service: service.options[0].value, location: location.options[0].value,
      tasks: [dog.tasks[0]],
    });
    assert.equal((await post(data)).status, 200);
    const [, options] = backend.mock.calls.at(-1).arguments;
    const { payload } = JSON.parse(options.body);
    assert.equal(payload.contact, '+381001234567');
    assert.equal(payload.status, undefined);
  }
  for (const invalid of [{ name: ' ' }, { lang: 'unknown' }, { contact: 'foo' },
    { note: 'a'.repeat(1001) }, { tasks: ['invalid'] }, { id: 'invalid' }]) {
    assert.equal((await post({ ...data, ...invalid })).status, 400);
  }
  assert.equal(backend.mock.callCount(), 1);
  assert.equal((await post({ ...data, serviceKey: 'not-a-service' })).status, 400);
  assert.equal((await post({ ...data, serviceKey: 'groups', service: 'obsolete price' })).status, 200);
  const updated = JSON.parse(backend.mock.calls.at(-1).arguments[1].body).payload;
  assert.equal(updated.service, TRANSLATIONS[data.lang].quiz.steps[0].options[1].value);
  outcome = 'limited';
  assert.equal((await post(data)).status, 429);
  outcome = 'unexpected';
  assert.equal((await post(data)).status, 503);
  delete process.env.SUPABASE_SECRET_KEY;
  assert.equal((await post(data)).status, 503);
});
