/**
 * Leonid Vakalov K9 — UTM attribution & conditional analytics (GA4 + Meta Pixel).
 * Zero external requests and zero console errors when analytics IDs are empty.
 */
import { SITE_CONFIG } from './config.js';

const UTM_KEYS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'fbclid',
  'gclid',
];

const STORAGE_KEYS = {
  session: 'lv_utm_session',
  firstTouch: 'lv_utm_first',
  lastTouch: 'lv_utm_last',
};

const GA4_RE = /^G-[A-Z0-9]+$/i;
const META_PIXEL_RE = /^d{5,20}$/;

function safeRead(storage, key) {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function safeWrite(storage, key, value) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

function captureUtm() {
  const params = new URLSearchParams(window.location.search);
  const incoming = {};
  let hasIncomingUtm = false;

  for (const key of UTM_KEYS) {
    const val = params.get(key);
    if (val && val.trim()) {
      incoming[key] = val.trim();
      hasIncomingUtm = true;
    }
  }

  const now = new Date().toISOString();
  const baseMeta = {
    landing_page: window.location.pathname + window.location.search,
    referrer: document.referrer || '',
    captured_at: now,
  };

  let session = safeRead(window.sessionStorage, STORAGE_KEYS.session);
  if (!session) {
    session = { ...baseMeta, ...incoming };
    safeWrite(window.sessionStorage, STORAGE_KEYS.session, session);
  } else if (hasIncomingUtm) {
    session = { ...session, ...incoming, captured_at: now };
    safeWrite(window.sessionStorage, STORAGE_KEYS.session, session);
  }

  let firstTouch = safeRead(window.localStorage, STORAGE_KEYS.firstTouch);
  if (!firstTouch) {
    firstTouch = { ...baseMeta, ...incoming };
    safeWrite(window.localStorage, STORAGE_KEYS.firstTouch, firstTouch);
  }

  let lastTouch = safeRead(window.localStorage, STORAGE_KEYS.lastTouch);
  if (hasIncomingUtm) {
    lastTouch = { ...baseMeta, ...incoming };
    safeWrite(window.localStorage, STORAGE_KEYS.lastTouch, lastTouch);
  } else if (!lastTouch) {
    lastTouch = { ...firstTouch };
    safeWrite(window.localStorage, STORAGE_KEYS.lastTouch, lastTouch);
  }

  return { session, firstTouch, lastTouch };
}

function getActiveUtmFields() {
  const session = safeRead(window.sessionStorage, STORAGE_KEYS.session) || {};
  const lastTouch = safeRead(window.localStorage, STORAGE_KEYS.lastTouch) || {};
  const out = {};
  for (const key of UTM_KEYS) {
    const val = session[key] || lastTouch[key];
    if (val) out[key] = val;
  }
  return out;
}

function getUtm() {
  const session = safeRead(window.sessionStorage, STORAGE_KEYS.session) || null;
  const firstTouch = safeRead(window.localStorage, STORAGE_KEYS.firstTouch) || null;
  const lastTouch = safeRead(window.localStorage, STORAGE_KEYS.lastTouch) || null;
  return {
    session,
    firstTouch,
    lastTouch,
    current: {
      ...(lastTouch || {}),
      ...(session || {}),
      ...getActiveUtmFields(),
    },
  };
}

function initAnalytics() {
  const analytics = (SITE_CONFIG && SITE_CONFIG.analytics) || {};
  const ga4Id = String(analytics.ga4MeasurementId || analytics.ga4Id || '').trim();
  const metaPixelId = String(analytics.metaPixelId || '').trim();

  if (GA4_RE.test(ga4Id) && typeof window.gtag !== 'function') {
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(ga4Id);
    document.head.appendChild(script);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', ga4Id);
  }

  if (META_PIXEL_RE.test(metaPixelId) && typeof window.fbq !== 'function') {
    !(function (f, b, e, v, n, t, s) {
      if (f.fbq) return;
      n = f.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!f._fbq) f._fbq = n;
      n.push = n;
      n.loaded = true;
      n.version = '2.0';
      n.queue = [];
      t = b.createElement(e);
      t.async = true;
      t.src = v;
      s = b.getElementsByTagName(e)[0];
      s.parentNode.insertBefore(t, s);
    })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', metaPixelId);
    window.fbq('track', 'PageView');
  }
}

const FB_STANDARD_EVENTS = {
  generate_lead: 'Lead',
  quiz_complete: 'Lead',
  cta_click: 'Contact',
  messenger_click: 'Contact',
  select_service: 'ViewContent',
};

function trackEvent(eventName, params = {}) {
  if (!eventName) return;
  const payload = {
    lang: document.documentElement.lang || 'ru',
    ...getActiveUtmFields(),
    ...params,
  };

  if (typeof window.gtag === 'function') {
    window.gtag('event', eventName, payload);
  }

  if (typeof window.fbq === 'function') {
    const fbStandard = FB_STANDARD_EVENTS[eventName];
    if (fbStandard) {
      window.fbq('track', fbStandard, payload);
    } else {
      window.fbq('trackCustom', eventName, payload);
    }
  }
}

function trackLead(params = {}) {
  trackEvent('generate_lead', params);
}

function detectChannel(href) {
  const lower = href.toLowerCase();
  if (lower.startsWith('tel:')) return 'phone';
  if (lower.startsWith('mailto:')) return 'email';
  if (lower.includes('t.me/')) return 'telegram';
  if (lower.includes('wa.me/')) return 'whatsapp';
  if (lower.startsWith('viber://')) return 'viber';
  if (lower.includes('instagram.com/')) return 'instagram';
  if (lower.includes('facebook.com/')) return 'facebook';
  return null;
}

function bindDelegatedListeners() {
  document.addEventListener('click', (event) => {
    const link = event.target && event.target.closest ? event.target.closest('a[href]') : null;
    if (!link) return;
    const href = link.getAttribute('href') || '';
    const channel = detectChannel(href);
    if (!channel) return;
    trackEvent('cta_click', { channel, href });
  });

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!form || form.tagName !== 'FORM') return;
    if (form.id === 'quizSubmit' || form.classList.contains('quiz-submit') || form.hasAttribute('data-booking-form')) {
      trackLead({ form_id: form.id || 'booking' });
    }
  });
}

captureUtm();
initAnalytics();
bindDelegatedListeners();

window.LVTracking = Object.freeze({
  getUtm,
  trackEvent,
  trackLead,
});
