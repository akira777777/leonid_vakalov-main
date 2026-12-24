import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer, request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { chromium, webkit } from 'playwright-core';

const origin = process.env.CLOUDFLARE_TEST_URL || 'http://127.0.0.1:8787';
const mediaPath = /\/assets\/practice\/pitch-\d\.mp4$/;

// WebKit can fetch media outside Playwright's page network events.
async function observeMedia(t) {
  const requests = [];
  const server = createServer((request, response) => {
    const target = new URL(request.url, origin);
    const send = target.protocol === 'https:' ? httpsRequest : httpRequest;
    const headers = { ...request.headers, host: target.host };
    const capture = mediaPath.test(target.pathname) ? { path: target.pathname, range: headers.range } : null;
    if (capture) requests.push(capture);
    const upstream = send(target, { method: request.method, headers }, asset => {
      if (capture) Object.assign(capture, { status: asset.statusCode, headers: asset.headers });
      response.writeHead(asset.statusCode, asset.headers);
      asset.pipe(response);
    });
    upstream.on('error', () => response.destroy());
    response.on('close', () => upstream.destroy());
    request.pipe(upstream);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  return { url: `http://127.0.0.1:${server.address().port}`, requests };
}

for (const [name, engine, options] of [
  ['Chromium', chromium, { channel: 'chrome' }],
  ['WebKit', webkit, {}],
]) {
  test(`${name} loads clips on demand and plays and seeks through HTTP ranges`, async t => {
    const { url, requests } = await observeMedia(t);
    const browser = await engine.launch(options);
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(7500);

    await page.goto(new URL('/en/#instagram', url).href);
    await page.locator('#instaGrid .insta-card').first().waitFor();
    assert.equal(requests.length, 0);

    for (const clip of ['pitch-1', 'pitch-2', 'pitch-3']) {
      const requestStart = requests.length;
      const trigger = page.locator(`#instaGrid .insta-card:has(img[src$="/${clip}.avif"])`);
      const player = page.locator('#viewerStage video');
      await trigger.press('Enter');
      await page.waitForFunction(() => {
        const video = document.querySelector('#viewerStage video');
        return video && !video.paused && video.currentTime > 0;
      });

      const position = await player.evaluate(video => {
        const time = video.duration * 0.65;
        video.currentTime = time;
        return time;
      });
      assert.ok(position > 0);
      await page.waitForFunction(time => {
        const video = document.querySelector('#viewerStage video');
        return video && !video.seeking && video.readyState >= 2 && video.currentTime >= time - 0.25;
      }, position);
      const clipRequests = requests.slice(requestStart);
      assert.ok(clipRequests.every(request => request.path === `/assets/practice/${clip}.mp4`));
      const partial = clipRequests.find(request => request.status === 206);
      assert.ok(partial, `Expected a 206 media response for ${clip}, got ${JSON.stringify(clipRequests)}`);
      assert.match(partial.headers['content-range'], /^bytes \d+-\d+\/\d+$/);
      assert.equal(partial.headers['accept-ranges'], 'bytes');
      assert.match(partial.range, /^bytes=/);

      await page.keyboard.press('Escape');
      await player.waitFor({ state: 'detached' });
      assert.ok(await trigger.evaluate(element => element === document.activeElement));
    }
  });
}
