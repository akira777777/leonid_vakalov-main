import { createRemoteJWKSet, jwtVerify } from 'jose';
import booking from '../api/booking.mjs';
import notify from '../api/notify.mjs';
import trainer from '../api/trainer.mjs';
import { videoResponse } from './video.mjs';
import videoSizes from './.generated-video-sizes.json' with { type: 'json' };

const canonicalHost = 'leonidvakalov.site';
const previewHost = 'preview.leonidvakalov.site';
const redirectHosts = new Set([`www.${canonicalHost}`, 'leonidvakalov.cloud', 'www.leonidvakalov.cloud']);
const endpoints = new Map([
  ['/api/booking', booking], ['/api/trainer', trainer], ['/api/notify', notify],
]);
const trainerAssets = new Set([
  '/booking.js', '/fonts.css', '/assets/favicon.svg',
  '/assets/real/leonid-doberman.avif', '/assets/real/leonid-tug-doberman-640.avif',
]);
const adminCsp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; " +
  "base-uri 'none'; form-action 'self'; frame-ancestors 'none'";

let accessKeys;
async function hasPreviewAccess(request, env) {
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  const { CF_ACCESS_TEAM_DOMAIN: issuer, CF_ACCESS_AUDIENCE: audience } = env;
  if (!token || !audience || !/^https:\/\/[a-z\d-]+\.cloudflareaccess\.com$/.test(issuer)) return false;
  try {
    if (accessKeys?.issuer !== issuer) {
      accessKeys = { issuer, keys: createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer)) };
    }
    await jwtVerify(token, accessKeys.keys, { issuer, audience, algorithms: ['RS256'], requiredClaims: ['exp'] });
    return true;
  } catch {
    return false;
  }
}

function withHeaders(response, { preview, admin, api, maintenance, path }) {
  const result = new Response(response.body, response);
  result.headers.set('X-Content-Type-Options', 'nosniff');
  result.headers.set('X-Frame-Options', 'DENY');
  result.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  result.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  if (preview || admin || api || maintenance) result.headers.set('Cache-Control', 'private, no-store');
  else if (path.startsWith('/assets/') && (result.ok || result.status === 304)) {
    result.headers.set('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
  }
  if (admin) result.headers.set('Content-Security-Policy', adminCsp);
  if (admin || preview) result.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return result;
}

function serviceUnavailable(data) {
  return Response.json(data, { status: 503, headers: { 'Retry-After': '3600' } });
}

function canonicalRedirect(url) {
  const target = new URL(`https://${canonicalHost}`);
  target.pathname = url.pathname;
  target.search = url.search;
  return Response.redirect(target, 301);
}

async function respond(request, env, context, { url, path, preview, admin, api, maintenance }) {
  if (preview && !await hasPreviewAccess(request, env)) return new Response('Forbidden', { status: 403 });
  const isRead = request.method === 'GET' || request.method === 'HEAD';
  if (!maintenance && !preview && isRead && redirectHosts.has(url.hostname) && !admin && !api) {
    return canonicalRedirect(url);
  }
  if (!maintenance && !preview && isRead && /^\/(?:sr|en|club-card)(?:\/|$)/.test(path)) {
    return Response.redirect(new URL('/', url), 301);
  }
  if (api) {
    const handler = endpoints.get(path);
    if (!handler) return Response.json({ ok: false }, { status: 404 });
    if (maintenance && handler !== trainer) return serviceUnavailable({ ok: false });
    return await handler.fetch(request);
  }
  if (path === '/maintenance' || path.startsWith('/maintenance/')) return new Response(null, { status: 404 });
  if (maintenance && !admin && !trainerAssets.has(path) && !/^\/assets\/fonts\/[\w-]+\.woff2$/.test(path)) {
    if (!isRead) return serviceUnavailable({ ok: false });
    const page = await env.ASSETS.fetch(new Request(new URL('/maintenance/', url), { method: request.method }));
    const headers = new Headers(page.headers);
    headers.set('Retry-After', '3600');
    return new Response(page.body, { status: 503, headers });
  }
  if (isRead && Object.hasOwn(videoSizes, path)) {
    return videoResponse(request, env.ASSETS, context, videoSizes[path]);
  }
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env, context) {
    const url = new URL(request.url);
    let path;
    try { path = decodeURIComponent(url.pathname); } catch { path = url.pathname; }
    const preview = url.hostname === previewHost || env.SITE_MODE === 'preview';
    const state = {
      url, path, preview,
      maintenance: !preview && env.SITE_MODE !== 'release',
      admin: path === '/admin' || path.startsWith('/admin/'),
      api: path === '/api' || path.startsWith('/api/'),
    };
    try {
      return withHeaders(await respond(request, env, context, state), state);
    } catch (error) {
      console.error('Worker request failed', error?.name || 'Error');
      return withHeaders(state.api ? serviceUnavailable({ ok: false }) : new Response(null, { status: 503 }), state);
    }
  },
};
