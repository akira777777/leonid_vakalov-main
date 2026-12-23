import {
  SITE_CONFIG,
  getActiveMessengers,
  formatMoney,
  formatSecondaryMoney,
  buildMessengerLink,
} from './config.js';
import { TRANSLATIONS } from './i18n.js';
import { normalizeContact } from './booking.js';

const SERVICE_IMAGES = {
  mobile: '/assets/real/shepherd-park.jpg',
  groups: '/assets/real/plyusha-frisbee-enhanced.jpg',
  hotel: '/assets/mini-hotel.jpg',
};

// Only bundled photos have AVIF variants. Custom posts can use any image URL.
const PHOTO_WIDTHS = {
  '/assets/real/shepherd-park.jpg': 1000,
  '/assets/real/leonid-doberman.jpg': 1000,
  '/assets/real/leonid-tug-doberman.jpg': 1000,
  '/assets/real/plyusha-frisbee-enhanced.jpg': 1100,
  '/assets/real/fast-track-drug.jpg': 1100,
  '/assets/mini-hotel.jpg': 1100,
};

function avifSrcset(path) {
  const width = PHOTO_WIDTHS[path];
  if (!width) return '';
  const base = path.slice(0, -4);
  return `${base}-640.avif 640w, ${base}.avif ${width}w`;
}

const MESSENGER_LABELS = {
  telegram: 'Telegram @Leonic66',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  viber: 'Viber',
};

const MESSENGER_SHORT = {
  telegram: 'Telegram',
  instagram: 'Instagram',
  whatsapp: 'WhatsApp',
  viber: 'Viber',
};

document.documentElement.classList.add('js');

function safeStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage may be unavailable in strict private mode or embedded webviews.
  }
}

function externalLinkAttrs(channel) {
  return channel === 'viber' ? '' : ' target="_blank" rel="noopener noreferrer"';
}

function applyMessengerLink(el, channel, text) {
  el.href = buildMessengerLink(channel, text);
  if (channel === 'viber') {
    el.removeAttribute('target');
    el.removeAttribute('rel');
  } else {
    el.setAttribute('target', '_blank');
    el.setAttribute('rel', 'noopener noreferrer');
  }
}

const state = {
  lang: detectInitialLang(),
  currency: safeStorageGet('terrak9_currency') || 'RSD',
  clubDiscount: false,
  activeService: 'mobile',
  activeInstaFilter: 'all',
  activeScheduleIdx: 0,
  quizStep: 0,
  replyContact: '',
  submission: null,
  calendarView: {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
  },
  quizData: {
    service: '',
    serviceKey: '',
    location: '',
    dog: '',
    tasks: [],
    name: '',
    note: '',
    checkIn: '',
    checkOut: '',
  },
  openFaqIdx: 0,
};

function detectInitialLang() {
  const path = window.location.pathname.toLowerCase();
  if (path === '/sr' || path.startsWith('/sr/')) return 'sr';
  if (path === '/en' || path.startsWith('/en/')) return 'en';
  const params = new URLSearchParams(window.location.search);
  const urlLang = params.get('lang');
  if (Object.hasOwn(TRANSLATIONS, urlLang)) return urlLang;
  return 'ru';
}

function initAnalytics() {
  const { metaPixelId, ga4MeasurementId } = SITE_CONFIG.analytics || {};
  if (metaPixelId && !window.fbq) {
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
  if (ga4MeasurementId && !window.gtag) {
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga4MeasurementId)}`;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () {
      window.dataLayer.push(arguments);
    };
    window.gtag('js', new Date());
    window.gtag('config', ga4MeasurementId);
  }
}

function trackEvent(eventName, params = {}) {
  const payload = { lang: state.lang, ...params };
  if (typeof window.fbq === 'function') {
    const fbMap = {
      quiz_complete: 'Lead',
      messenger_click: 'Contact',
      select_service: 'ViewContent',
    };
    const fbEvent = fbMap[eventName];
    if (fbEvent) {
      window.fbq('track', fbEvent, payload);
    } else {
      window.fbq('trackCustom', eventName, payload);
    }
  }
  if (typeof window.gtag === 'function') {
    window.gtag('event', eventName, payload);
  }
}

function getT() {
  return TRANSLATIONS[state.lang] || TRANSLATIONS.ru;
}

function resolvePath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc ? acc[key] : undefined), obj);
}

function renderCurrency() {
  document.querySelectorAll('[data-price]').forEach((el) => {
    const price = SITE_CONFIG.prices[el.dataset.price];
    if (price !== undefined) el.textContent = formatMoney(price, state.currency, state.lang);
  });
  document.querySelectorAll('[data-currency]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.currency === state.currency);
  });
}

function renderStaticI18n() {
  const t = getT();
  document.documentElement.lang = state.lang;
  document.title = t.meta.title;
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', t.meta.description);

  document.querySelectorAll('[data-brand-name]').forEach((el) => {
    el.textContent = SITE_CONFIG.brandName;
  });

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const val = resolvePath(t, el.dataset.i18n);
    if (typeof val === 'string' && el.textContent !== val) el.textContent = val;
  });

  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.lang === state.lang);
  });

  const primaryChannel = getActiveMessengers(state.lang)[0];
  const heroDirectBtn = document.getElementById('heroDirectMessengerBtn');
  if (heroDirectBtn) {
    applyMessengerLink(heroDirectBtn, primaryChannel, t.quiz.msgHeader);
  }

  const aboutInsta = document.getElementById('aboutInstaBtn');
  if (aboutInsta) aboutInsta.href = SITE_CONFIG.instagramUrl;
  const aboutTgGroup = document.getElementById('aboutTgGroupBtn');
  if (aboutTgGroup) aboutTgGroup.href = SITE_CONFIG.telegramGroupUrl;
  const aboutTg = document.getElementById('aboutTgBtn');
  if (aboutTg) aboutTg.href = buildMessengerLink('telegram', t.quiz.msgHeader);
  const instaFollow = document.getElementById('instaSectionFollowBtn');
  if (instaFollow) instaFollow.href = SITE_CONFIG.instagramUrl;
  const instaTgGroup = document.getElementById('instaSectionTgGroupBtn');
  if (instaTgGroup) instaTgGroup.href = SITE_CONFIG.telegramGroupUrl;
  const instaFb = document.getElementById('instaSectionFbBtn');
  if (instaFb) instaFb.href = SITE_CONFIG.facebookGroupUrl;
  const reviewsLink = document.getElementById('reviewsSocialLink');
  if (reviewsLink) reviewsLink.href = SITE_CONFIG.instagramUrl;
  const clubLink = document.querySelector('[data-i18n="pricing.clubCardOpen"]');
  if (clubLink) clubLink.href = `/club-card/?lang=${state.lang}`;

  const yearEl = document.getElementById('footerYear');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  renderDirectContacts();
}

function renderDirectContacts() {
  const hasPhone = Boolean(SITE_CONFIG.phoneRaw && SITE_CONFIG.phoneDisplay);
  const card = document.getElementById('directContactsCard');
  if (card) {
    const rows = [
      `<div class="direct-row">
        <span class="mono-label">Telegram (Direct)</span>
        <a href="${buildMessengerLink('telegram', getT().quiz.msgHeader)}" class="direct-value" target="_blank" rel="noopener noreferrer">@${SITE_CONFIG.telegramUsername}</a>
      </div>`,
      `<div class="direct-row">
        <span class="mono-label">Telegram Group</span>
        <a href="${SITE_CONFIG.telegramGroupUrl}" class="direct-value" target="_blank" rel="noopener noreferrer">${SITE_CONFIG.telegramGroupHandle} →</a>
      </div>`,
      `<div class="direct-row">
        <span class="mono-label">Instagram</span>
        <a href="${SITE_CONFIG.instagramUrl}" class="direct-value" target="_blank" rel="noopener noreferrer">${SITE_CONFIG.instagramHandle}</a>
      </div>`,
    ];
    if (hasPhone) {
      rows.push(`<div class="direct-row">
        <span class="mono-label">Phone / Viber / WhatsApp</span>
        <a href="tel:+${SITE_CONFIG.phoneRaw}" class="direct-value">${SITE_CONFIG.phoneDisplay}</a>
      </div>`);
    }
    rows.push(`<div class="direct-row">
      <span class="mono-label">Facebook</span>
      <a href="${SITE_CONFIG.facebookGroupUrl}" class="direct-value" target="_blank" rel="noopener noreferrer">Facebook Group →</a>
    </div>`);
    rows.push(`<div class="direct-row">
      <span class="mono-label">Languages</span>
      <span class="direct-value">Русский · Srpski · English</span>
    </div>`);
    card.innerHTML = rows.join('');
  }

  const footerList = document.getElementById('footerContactList');
  if (footerList) {
    const items = [
      `<li><a href="${buildMessengerLink('telegram', getT().quiz.msgHeader)}" target="_blank" rel="noopener noreferrer">Telegram: @${SITE_CONFIG.telegramUsername}</a></li>`,
      `<li><a href="${SITE_CONFIG.telegramGroupUrl}" target="_blank" rel="noopener noreferrer">Telegram Group: ${SITE_CONFIG.telegramGroupHandle}</a></li>`,
      `<li><a href="${SITE_CONFIG.instagramUrl}" target="_blank" rel="noopener noreferrer">Instagram: ${SITE_CONFIG.instagramHandle}</a></li>`,
      `<li><a href="${SITE_CONFIG.facebookGroupUrl}" target="_blank" rel="noopener noreferrer">Facebook Group</a></li>`,
    ];
    if (hasPhone) {
      items.unshift(`<li><a href="tel:+${SITE_CONFIG.phoneRaw}">${SITE_CONFIG.phoneDisplay}</a></li>`);
    }
    footerList.innerHTML = items.join('');
  }
}

function renderHeroFunnels() {
  const t = getT();
  const container = document.getElementById('heroFunnels');
  if (!container) return;

  container.innerHTML = t.hero.funnels
    .map(
      (f) => `
      <button type="button" class="funnel-card" data-jump-service="${f.id}">
        <span class="funnel-num">${f.num}</span>
        <span>
          <span class="funnel-title">${f.title}</span>
          <span class="funnel-sub">${f.sub}</span>
        </span>
      </button>
    `
    )
    .join('');

  container.querySelectorAll('[data-jump-service]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectService(btn.dataset.jumpService);
      document.getElementById('services')?.scrollIntoView({ behavior: 'smooth' });
    });
  });
}

function renderStats() {
  const t = getT();
  const container = document.getElementById('statsGrid');
  if (!container) return;

  container.innerHTML = t.stats
    .map(
      (s) => `
      <div class="stat-item ${s.wide ? 'stat-item-wide' : ''}">
        <div class="stat-value">${s.value}</div>
        <div class="stat-label">${s.label}</div>
      </div>
    `
    )
    .join('');
}

function renderAbout() {
  const t = getT();
  const stack = document.getElementById('credentialsStack');
  if (!stack) return;

  stack.innerHTML = t.about.credentials
    .map(
      (c) => `
      <article class="credential-card">
        <span class="credential-tag">${c.tag}</span>
        <h3>${c.title}</h3>
        <p>${c.text}</p>
      </article>
    `
    )
    .join('');
}

function updateTabs(container, selected) {
  container.querySelectorAll('[role="tab"]').forEach((tab) => {
    const active = tab === selected;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });
}

function selectService(id) {
  if (state.activeService === id) return;
  state.activeService = id;
  const tabs = document.getElementById('serviceTabs');
  updateTabs(tabs, tabs.querySelector(`[data-service-tab="${id}"]`));
  renderServicePanel();
}

function renderServices() {
  const t = getT();
  const tabsEl = document.getElementById('serviceTabs');
  if (!tabsEl) return;

  tabsEl.innerHTML = t.services.tabs
    .map(
      (tab) => `
      <button type="button" role="tab" aria-selected="${tab.id === state.activeService}" class="service-tab ${tab.id === state.activeService ? 'is-active' : ''}" data-service-tab="${tab.id}">
        ${tab.label}
      </button>
    `
    )
    .join('');

  tabsEl.querySelectorAll('[data-service-tab]').forEach((btn) => {
    btn.addEventListener('click', () => selectService(btn.dataset.serviceTab));
  });
  renderServicePanel();
}

function renderServicePanel() {
  const item = getT().services.items[state.activeService];
  const img = document.getElementById('serviceImage');
  if (img) {
    const path = SERVICE_IMAGES[state.activeService];
    if (img.getAttribute('src') !== path) {
      img.parentElement.querySelector('source').srcset = avifSrcset(path);
      img.src = path;
    }
    img.alt = item.imageAlt;
  }

  document.getElementById('serviceMetricLabel').textContent = item.metricLabel;
  document.getElementById('serviceMetricValue').textContent = item.metricValue;
  document.getElementById('serviceTag').textContent = item.tag;
  document.getElementById('serviceTitle').textContent = item.title;
  document.getElementById('serviceDesc').textContent = item.desc;

  renderServicePrice();

  document.getElementById('serviceBullets').innerHTML = item.bullets
    .map((b) => `<li>${b}</li>`)
    .join('');

  const ctaBtn = document.getElementById('serviceCtaBtn');
  ctaBtn.textContent = item.cta;
  ctaBtn.onclick = () => jumpToQuizWithService(state.activeService);
}

function renderServicePrice() {
  const { priceNote } = getT().services.items[state.activeService];
  const keys = { single: 'singleSession', base: 'basePack5', groupSingle: 'groupSingle', hotelDay: 'hotelDay' };
  document.getElementById('servicePriceNote').textContent = priceNote.replace(
    /\{(single|base|groupSingle|hotelDay)\}/g,
    (_, key) => formatMoney(SITE_CONFIG.prices[keys[key]], state.currency, state.lang)
  );
}

function renderGallery() {
  const t = getT().instagram;
  const posts = SITE_CONFIG.gallery;
  const grid = document.getElementById('instaGrid');
  const filters = document.getElementById('instaFilters');
  const viewer = document.getElementById('mediaViewer');
  const stage = document.getElementById('viewerStage');
  const title = document.getElementById('viewerTitle');
  const link = document.getElementById('viewerLink');
  const close = document.getElementById('viewerClose');
  const prev = document.getElementById('viewerPrev');
  const next = document.getElementById('viewerNext');
  const watch = document.getElementById('watchSession');
  const kind = post => post.video || post.type === 'reel' ? 'video' : 'photo';
  const matches = (post, key) => key === 'all' || post.category === key || kind(post) === key;
  const platform = post => post.url.startsWith('https://t.me/') ? 'Telegram' : 'Instagram';
  let selection;
  let index;

  filters.setAttribute('aria-label', t.title);
  filters.innerHTML = t.filters.map(({ id, label }) => `
    <button class="service-tab" type="button" data-insta-filter="${id}">
      ${label} <small>${posts.filter(post => matches(post, id)).length}</small>
    </button>`).join('');
  grid.innerHTML = posts.map((post, i) => {
    const srcset = avifSrcset(post.image);
    const video = kind(post) === 'video';
    return `<button type="button" class="insta-card" data-index="${i}" aria-haspopup="dialog">
      <picture>
        ${srcset ? `<source type="image/avif" srcset="${srcset}" sizes="(max-width: 760px) 50vw, 320px">` : ''}
        <img src="${post.image}" alt="" loading="lazy" decoding="async">
      </picture>
      <span class="media-type">${platform(post)}${video ? ' · ' + (post.duration || 'Reel') : ''}</span>
      ${video ? '<span aria-hidden="true" class="play-icon"></span>' : ''}
      <span class="media-title">${escapeHtml((post.subject || post.title)[state.lang])}</span>
    </button>`;
  }).join('');

  function filter(key) {
    state.activeInstaFilter = key;
    for (const btn of filters.children) {
      const active = btn.dataset.instaFilter === key;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
    selection = posts.filter(post => matches(post, key));
    posts.forEach((post, i) => { grid.children[i].hidden = !selection.includes(post); });
  }
  filters.onclick = event => {
    const btn = event.target.closest('button');
    if (btn) filter(btn.dataset.instaFilter);
  };
  filter(state.activeInstaFilter);

  function show(position) {
    index = (position + selection.length) % selection.length;
    const post = selection[index];
    const label = post.title[state.lang];
    document.getElementById('viewerPosition').textContent = (index + 1) + ' / ' + selection.length;
    title.textContent = label;
    link.href = post.url;
    link.textContent = platform(post) + ' ↗';
    stage.replaceChildren();
    if (post.video) {
      const video = document.createElement('video');
      video.controls = video.playsInline = true;
      video.setAttribute('aria-label', label);
      video.poster = post.image;
      video.src = post.video;
      stage.append(video);
      video.play().catch(() => { /* Native controls remain available. */ });
    } else if (post.type === 'reel') {
      const frame = document.createElement('iframe');
      frame.title = label;
      frame.allow = 'fullscreen';
      frame.src = 'https://www.instagram.com/reel/' + post.id + '/embed/';
      stage.append(frame);
    } else {
      const picture = document.createElement('picture');
      if (/\.jpg$/i.test(post.image)) {
        const source = document.createElement('source');
        source.type = 'image/avif';
        source.srcset = post.image.replace(/\.jpg$/i, '.avif');
        picture.append(source);
      }
      const image = new Image();
      image.alt = label;
      image.src = post.image;
      picture.append(image);
      stage.append(picture);
    }
    if (!viewer.open) viewer.showModal();
  }
  grid.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    filter(state.activeInstaFilter);
    show(selection.indexOf(posts[button.dataset.index]));
  };
  watch.hidden = !posts.some(post => post.video);
  watch.onclick = () => {
    selection = posts.filter(post => post.video);
    show(0);
  };
  close.setAttribute('aria-label', t.close);
  prev.setAttribute('aria-label', t.prev);
  next.setAttribute('aria-label', t.next);
  close.onclick = () => viewer.close();
  viewer.onclick = event => { if (event.target === viewer) viewer.close(); };
  viewer.onclose = () => stage.replaceChildren();
  prev.onclick = () => show(index - 1);
  next.onclick = () => show(index + 1);
  viewer.onkeydown = event => {
    if (event.target.tagName === 'VIDEO') return;
    if (event.key === 'ArrowLeft') prev.click();
    if (event.key === 'ArrowRight') next.click();
  };
}

function renderHotelDeep() {
  const t = getT();
  const timelineEl = document.getElementById('hotelTimeline');
  if (timelineEl) {
    timelineEl.innerHTML = t.hotelDeep.schedule
      .map(
        (slot, idx) => `
        <button type="button" class="timeline-item ${idx === state.activeScheduleIdx ? 'is-active' : ''}" data-schedule-idx="${idx}">
          <div class="timeline-top">
            <span class="timeline-time">${slot.time}</span>
            <span class="timeline-title">${slot.title}</span>
          </div>
          <p class="timeline-detail">${slot.detail}</p>
        </button>
      `
      )
      .join('');

    timelineEl.querySelectorAll('[data-schedule-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        timelineEl.querySelector('.is-active')?.classList.remove('is-active');
        state.activeScheduleIdx = Number(btn.dataset.scheduleIdx);
        btn.classList.add('is-active');
      });
    });
  }

  const pillarsEl = document.getElementById('hotelPillars');
  if (pillarsEl) {
    pillarsEl.innerHTML = t.hotelDeep.pillars
      .map(
        (p) => `
        <div class="pillar-card">
          <span class="pillar-badge">${p.badge}</span>
          <h4>${p.title}</h4>
          <p>${p.text}</p>
        </div>
      `
      )
      .join('');
  }
  renderHotelCalendar();
}

function todayIso() {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

function toIsoDate(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseIsoDate(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function diffNights(checkIn, checkOut) {
  const a = parseIsoDate(checkIn);
  const b = parseIsoDate(checkOut);
  if (!a || !b || b <= a) return 0;
  return Math.round((b - a) / 86400000);
}

function formatDisplayDate(iso) {
  const d = parseIsoDate(iso);
  if (!d) return '';
  return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
}

function formatNightsLabel(nights, lang = state.lang) {
  const forms = getT().calendar.nightsForms;
  if (lang === 'ru') {
    const mod10 = nights % 10;
    const mod100 = nights % 100;
    if (mod10 === 1 && mod100 !== 11) return `${nights} ${forms[0]}`;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${nights} ${forms[1]}`;
    return `${nights} ${forms[2]}`;
  }
  if (lang === 'sr') {
    const mod10 = nights % 10;
    const mod100 = nights % 100;
    if (mod10 === 1 && mod100 !== 11) return `${nights} ${forms[0]}`;
    return `${nights} ${forms[1]}`;
  }
  return `${nights} ${nights === 1 ? forms[0] : forms[1]}`;
}

function formatDatesRangeText(lang = state.lang) {
  const { checkIn, checkOut } = state.quizData;
  if (!checkIn) return '';
  if (checkOut && checkOut > checkIn) {
    const nights = diffNights(checkIn, checkOut);
    return `${formatDisplayDate(checkIn)} — ${formatDisplayDate(checkOut)} (${formatNightsLabel(nights, lang)})`;
  }
  return formatDisplayDate(checkIn);
}

function getHotelNightlyRate() {
  const base = SITE_CONFIG.prices.hotelDay;
  return state.clubDiscount ? Math.round(base * 0.9) : base;
}

function isHotelSelected() {
  const t = getT();
  const d = state.quizData;
  return (
    d.serviceKey === 'hotel' ||
    d.service === t.quiz.steps[0].options[2]?.value ||
    d.location === t.quiz.steps[1].options[3]?.value
  );
}

function handleCalendarDaySelect(iso) {
  if (!iso || iso < todayIso()) return;
  const d = state.quizData;
  if (!d.checkIn || (d.checkIn && d.checkOut)) {
    d.checkIn = iso;
    d.checkOut = '';
  } else if (iso <= d.checkIn) {
    d.checkIn = iso;
    d.checkOut = '';
  } else {
    d.checkOut = iso;
  }
  syncCalendarsUI();
}

function shiftCalendarMonth(delta) {
  const now = new Date();
  const minVal = now.getFullYear() * 12 + now.getMonth();
  const nextVal = Math.max(minVal, state.calendarView.year * 12 + state.calendarView.month + delta);
  state.calendarView.year = Math.floor(nextVal / 12);
  state.calendarView.month = nextVal % 12;
  syncCalendarsUI();
}

function clearCalendarDates() {
  state.quizData.checkIn = '';
  state.quizData.checkOut = '';
  syncCalendarsUI();
}

function buildCalendarGridHtml() {
  const c = getT().calendar;
  const { year, month } = state.calendarView;
  const now = new Date();
  const isAtMinMonth = year === now.getFullYear() && month === now.getMonth();
  const today = todayIso();
  const { checkIn, checkOut } = state.quizData;

  const firstDay = new Date(year, month, 1);
  const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < startOffset; i++) {
    cells.push('<span class="cal-day cal-day-empty" aria-hidden="true"></span>');
  }
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = toIsoDate(year, month, day);
    const isPast = iso < today;
    const isToday = iso === today;
    const isStart = iso === checkIn;
    const isEnd = iso === checkOut;
    const isInRange = Boolean(checkIn && checkOut && iso > checkIn && iso < checkOut);
    const classes = ['cal-day'];
    if (isToday) classes.push('is-today');
    if (isStart) classes.push('is-start');
    if (isEnd) classes.push('is-end');
    if (isInRange) classes.push('is-in-range');
    const ariaLabel = `${day} ${c.months[month]} ${year}`;
    cells.push(
      `<button type="button" class="${classes.join(' ')}" data-cal-date="${iso}" aria-label="${escapeHtml(ariaLabel)}" aria-pressed="${isStart || isEnd}"${isPast ? ' disabled' : ''}>${day}</button>`
    );
  }

  return `
    <div class="cal-widget">
      <div class="cal-header">
        <button type="button" class="cal-nav-btn" data-cal-nav="-1" aria-label="${escapeHtml(c.prevMonth)}"${isAtMinMonth ? ' disabled' : ''}>←</button>
        <div class="cal-month-title" aria-live="polite">${escapeHtml(c.months[month])} ${year}</div>
        <button type="button" class="cal-nav-btn" data-cal-nav="1" aria-label="${escapeHtml(c.nextMonth)}">→</button>
      </div>
      <div class="cal-weekdays" aria-hidden="true">
        ${c.weekdays.map((w) => `<span>${escapeHtml(w)}</span>`).join('')}
      </div>
      <div class="cal-grid" role="group" aria-label="${escapeHtml(c.months[month])} ${year}">
        ${cells.join('')}
      </div>
    </div>
  `;
}

function buildCalendarSummaryHtml(showCta) {
  const c = getT().calendar;
  const { checkIn, checkOut } = state.quizData;
  const nights = diffNights(checkIn, checkOut);
  const nightly = getHotelNightlyRate();
  const totalRsd = nights * nightly;
  const hasAny = Boolean(checkIn);

  let statusHtml = '';
  if (nights > 0) {
    statusHtml = `
      <div class="cal-estimate-row">
        <div>
          <span class="cal-stat-label">${escapeHtml(c.nightsLabel)}</span>
          <strong class="cal-stat-val">${escapeHtml(formatNightsLabel(nights))}</strong>
        </div>
        <div>
          <span class="cal-stat-label">${escapeHtml(c.estimateLabel)}</span>
          <strong class="cal-stat-val cal-stat-price">${escapeHtml(formatMoney(totalRsd, state.currency, state.lang))}</strong>
          <span class="cal-stat-sub">${escapeHtml(formatSecondaryMoney(totalRsd, state.currency, state.lang))}</span>
        </div>
      </div>
    `;
  } else {
    statusHtml = `<p class="cal-hint-text">${escapeHtml(checkIn ? c.pickCheckoutHint : c.emptyHint)}</p>`;
  }

  return `
    <div class="cal-summary">
      <div class="cal-dates-pair">
        <div class="cal-date-box ${checkIn ? 'has-value' : ''}">
          <span class="cal-stat-label">${escapeHtml(c.checkInLabel)}</span>
          <strong>${escapeHtml(checkIn ? formatDisplayDate(checkIn) : c.notSelected)}</strong>
        </div>
        <div class="cal-date-box ${checkOut ? 'has-value' : ''}">
          <span class="cal-stat-label">${escapeHtml(c.checkOutLabel)}</span>
          <strong>${escapeHtml(checkOut ? formatDisplayDate(checkOut) : c.notSelected)}</strong>
        </div>
      </div>
      ${statusHtml}
      <p class="cal-rate-note">${escapeHtml(c.rateNote)} (${escapeHtml(formatMoney(nightly, state.currency, state.lang))})</p>
      <div class="cal-actions">
        ${showCta ? `<button type="button" class="btn btn-primary" data-cal-book>${escapeHtml(nights > 0 ? c.bookBtn : c.bookBtnDefault)}</button>` : ''}
        <button type="button" class="btn btn-outline btn-sm" data-cal-clear${hasAny ? '' : ' hidden'}>${escapeHtml(c.clearBtn)}</button>
      </div>
    </div>
  `;
}

function bindCalendarEvents(root) {
  root.querySelectorAll('[data-cal-nav]').forEach((btn) => {
    btn.addEventListener('click', () => shiftCalendarMonth(Number(btn.dataset.calNav)));
  });
  root.querySelectorAll('[data-cal-date]').forEach((btn) => {
    btn.addEventListener('click', () => handleCalendarDaySelect(btn.dataset.calDate));
  });
  root.querySelector('[data-cal-clear]')?.addEventListener('click', () => clearCalendarDates());
  root.querySelector('[data-cal-book]')?.addEventListener('click', () => {
    jumpToQuizWithService('hotel');
  });
}

function renderHotelCalendar() {
  const card = document.getElementById('hotelCalendarCard');
  if (!card) return;
  const c = getT().calendar;
  card.innerHTML = `
    <div class="hotel-cal-info">
      <span class="eyebrow">${escapeHtml(c.eyebrow)}</span>
      <h3 class="hotel-cal-title">${escapeHtml(c.title)}</h3>
      <p class="hotel-cal-lead">${escapeHtml(c.lead)}</p>
      ${buildCalendarSummaryHtml(true)}
    </div>
    <div class="hotel-cal-grid-wrap">
      ${buildCalendarGridHtml()}
    </div>
  `;
  bindCalendarEvents(card);
}

function renderQuizCalendar() {
  const wrap = document.getElementById('quizCalendarWrap');
  if (!wrap) return;
  const show = isHotelSelected();
  wrap.hidden = !show;
  if (!show) {
    wrap.innerHTML = '';
    return;
  }
  const c = getT().calendar;
  wrap.innerHTML = `
    <div class="quiz-cal-head">
      <div class="task-chips-label">${escapeHtml(c.quizTitle)}</div>
      <span class="quiz-cal-sub">${escapeHtml(c.quizHint)}</span>
    </div>
    ${buildCalendarGridHtml()}
    ${buildCalendarSummaryHtml(false)}
  `;
  bindCalendarEvents(wrap);
}

function syncCalendarsUI() {
  renderHotelCalendar();
  renderQuizCalendar();
  if (state.quizStep === 3) {
    const updated = buildQuizSummaryText();
    const preview = document.getElementById('quizMsgPreview');
    if (preview) preview.textContent = updated;
    document.querySelectorAll('#quizMessengerGrid [data-msg-channel]').forEach((a) => {
      a.href = buildMessengerLink(a.dataset.msgChannel, updated);
    });
    refreshBookingStatus?.();
  }
}


function renderMethod() {
  const t = getT();
  document.getElementById('methodDoList').innerHTML = t.method.doList
    .map((x) => `<li>${x}</li>`)
    .join('');
  document.getElementById('methodDontList').innerHTML = t.method.dontList
    .map((x) => `<li>${x}</li>`)
    .join('');
}

function renderPricing() {
  const t = getT();
  const grid = document.getElementById('pricingGrid');
  if (!grid) return;

  const clubBtn = document.getElementById('clubDiscountToggle');
  if (clubBtn) {
    clubBtn.classList.toggle('is-active', state.clubDiscount);
    clubBtn.setAttribute('aria-pressed', String(state.clubDiscount));
  }

  grid.innerHTML = t.pricing.cards
    .map((card) => {
      const baseRsd = SITE_CONFIG.prices[card.priceKey];
      const isHotelDiscounted = state.clubDiscount && card.id === 'hotel';
      const finalRsd = isHotelDiscounted ? Math.round(baseRsd * 0.9) : baseRsd;
      const mainMoney = formatMoney(finalRsd, state.currency, state.lang);
      const oldMoney = isHotelDiscounted
        ? `<span class="price-old">${formatMoney(baseRsd, state.currency, state.lang)}</span>`
        : '';
      const secMoney = formatSecondaryMoney(finalRsd, state.currency, state.lang);
      const extraHtml = isHotelDiscounted
        ? `<div class="price-extra">${state.lang === 'sr' ? '2. boravak −5% (1.900 RSD) · 3.+ −10% max' : state.lang === 'en' ? '2nd stay −5% (1,900 RSD) · 3rd+ −10% max' : '2-й визит −5% (1 900 RSD) · 3-й+ −10% макс.'}</div>`
        : card.extraNoteKey
          ? `<div class="price-extra">${card.extraNotePrefix} ${formatMoney(SITE_CONFIG.prices[card.extraNoteKey], state.currency, state.lang)}${card.extraNoteSuffix || ''}</div>`
          : '';

      return `
        <article class="price-card ${card.featured ? 'is-featured' : ''}">
          ${card.featured ? `<span class="price-badge">${t.pricing.popularBadge}</span>` : ''}
          <h3>${card.name}</h3>
          <p class="price-subtitle">${card.subtitle}</p>
          <div class="price-amount-block">
            <div class="price-main">${oldMoney}${mainMoney}</div>
            <div class="price-meta">
              <span>${secMoney}</span>
              <span>${card.unit}</span>
            </div>
            ${extraHtml}
          </div>
          <ul class="price-features">
            ${card.features.map((f) => `<li>${f}</li>`).join('')}
          </ul>
          <button type="button" class="btn ${card.featured ? 'btn-primary' : 'btn-outline'}" data-price-cta="${card.quizService}">
            ${card.cta}
          </button>
        </article>
      `;
    })
    .join('');

  grid.querySelectorAll('[data-price-cta]').forEach((btn) => {
    btn.addEventListener('click', () => jumpToQuizWithService(btn.dataset.priceCta));
  });

  const clubCtaBtn = document.getElementById('clubBannerCtaBtn');
  if (clubCtaBtn) {
    clubCtaBtn.onclick = () => {
      state.quizData.note = t.pricing.clubQuizNote;
      state.quizStep = 0;
      renderQuiz();
      document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth' });
    };
  }
}

function renderCoverageAndReviews() {
  const t = getT();
  document.getElementById('zonesList').innerHTML = t.coverage.zones
    .map(
      (z) => `
      <div class="zone-card">
        <div class="zone-top">
          <h3>${z.city}</h3>
          <span class="zone-note">${z.note}</span>
        </div>
        <p>${z.areas}</p>
      </div>
    `
    )
    .join('');

  document.getElementById('reviewsGrid').innerHTML = t.coverage.reviews
    .map(
      (r) => `
      <article class="review-card">
        <div>
          <div class="review-stars">
            <span aria-label="5 out of 5 stars">★★★★★</span>
            <span class="review-lang">${r.lang}</span>
          </div>
          <p class="review-text" style="margin-top: 12px;">«${r.text}»</p>
        </div>
        <div class="review-author">
          <strong>${r.author}</strong>
          <span>${r.dog}</span>
        </div>
      </article>
    `
    )
    .join('');
}

function buildQuizSummaryText() {
  const t = getT();
  const f = t.quiz.msgFields;
  const d = state.quizData;
  const lines = [t.quiz.msgHeader];
  if (d.service) lines.push(`• ${f.service}: ${d.service}`);
  if (d.location) lines.push(`• ${f.location}: ${d.location}`);
  const datesText = formatDatesRangeText(state.lang);
  if (datesText) lines.push(`• ${f.dates}: ${datesText}`);
  if (d.dog) lines.push(`• ${f.dog}: ${d.dog}`);
  if (d.tasks.length) lines.push(`• ${f.tasks}: ${d.tasks.join(', ')}`);
  if (d.name) lines.push(`• ${f.name}: ${d.name}`);
  if (d.note) lines.push(`• ${f.note}: ${d.note}`);
  lines.push(`• ${f.lang}: ${state.lang.toUpperCase()}`);
  return lines.join('\n');
}

function jumpToQuizWithService(serviceId) {
  trackEvent('select_service', { service: serviceId });
  const t = getT();
  const mapIdx = { mobile: 0, groups: 1, hotel: 2 };
  const opt = t.quiz.steps[0].options[mapIdx[serviceId] ?? 0];
  if (opt) {
    state.quizData.service = opt.value;
    state.quizData.serviceKey = serviceId;
    state.quizStep = 1;
    renderQuiz();
  }
  document.getElementById('booking')?.scrollIntoView({ behavior: 'smooth' });
}

function bindBookingForm(body, labels) {
  const form = body.querySelector('#quizSubmit');
  const contact = form.querySelector('#quizContact');
  const button = form.querySelector('button');
  const status = form.querySelector('[role="status"]');
  const buildSubmissionNote = () => {
    const parts = [];
    const datesText = formatDatesRangeText(state.lang);
    if (datesText) parts.push(`${getT().quiz.msgFields.dates}: ${datesText}`);
    if (state.quizData.note.trim()) parts.push(state.quizData.note.trim());
    return parts.join('\n').slice(0, 1000);
  };
  const formData = () => ({
    service: state.quizData.service,
    location: state.quizData.location,
    dog: state.quizData.dog,
    tasks: state.quizData.tasks,
    name: state.quizData.name,
    note: buildSubmissionNote(),
    lang: state.lang,
    contact: normalizeContact(state.replyContact),
  });
  const update = () => {
    const attempt = state.submission;
    const phase = attempt?.snapshot === JSON.stringify(formData()) ? attempt.phase : '';
    button.disabled = phase === 'sending' || phase === 'sent';
    button.textContent = phase === 'sending' ? labels.sending : labels.submit;
    status.textContent = phase && phase !== 'sending' ? labels[phase] : '';
  };
  contact.addEventListener('input', () => { state.replyContact = contact.value; });
  for (const field of body.querySelectorAll('input, textarea')) field.addEventListener('input', update);
  refreshBookingStatus = update;
  update();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    if (!state.quizData.name.trim() || !normalizeContact(contact.value)) {
      status.textContent = labels.invalid;
      (state.quizData.name.trim() ? contact : body.querySelector('#quizNameInput')).focus();
      return;
    }
    state.replyContact = contact.value;
    const data = formData();
    const current = JSON.stringify(data);
    // Keep the same ID on retries, even if the previous response was lost.
    if (state.submission?.snapshot !== current) {
      state.submission = { snapshot: current, id: crypto.randomUUID() };
    }
    const attempt = state.submission;
    attempt.phase = 'sending';
    update();
    try {
      const response = await fetch('/api/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...data, id: attempt.id }),
        signal: AbortSignal.timeout(15000),
      });
      if (response.status === 429) attempt.phase = 'limited';
      else if (response.ok && (await response.json()).ok === true) attempt.phase = 'sent';
      else attempt.phase = 'failed';
    } catch {
      attempt.phase = 'failed';
    }
    if (state.submission === attempt) refreshBookingStatus?.();
  });
}

// The user may go back and reopen step four while a request is pending.
let refreshBookingStatus;
function renderQuiz() {
  refreshBookingStatus = null;
  const t = getT();
  const stepIdx = state.quizStep;
  const totalSteps = t.quiz.steps.length;
  const step = t.quiz.steps[stepIdx];

  document.getElementById('quizStepCounter').textContent = `${t.quiz.stepLabel} ${stepIdx + 1} ${t.quiz.ofLabel} ${totalSteps}`;
  document.getElementById('quizProgressFill').style.width = `${((stepIdx + 1) / totalSteps) * 100}%`;

  const body = document.getElementById('quizBody');
  const backBtn = document.getElementById('quizBackBtn');
  const nextBtn = document.getElementById('quizNextBtn');

  backBtn.textContent = t.quiz.backBtn;
  backBtn.hidden = stepIdx === 0;
  backBtn.onclick = () => {
    state.quizStep = Math.max(0, state.quizStep - 1);
    renderQuiz();
  };

  if (stepIdx === 0 || stepIdx === 1) {
    const field = stepIdx === 0 ? 'service' : 'location';
    body.innerHTML = `
      <h3 class="quiz-question">${step.question}</h3>
      <div class="quiz-options">
        ${step.options
          .map(
            (opt, idx) => `
            <button type="button" class="quiz-opt ${state.quizData[field] === opt.value ? 'is-selected' : ''}" data-quiz-opt="${encodeURIComponent(opt.value)}" data-quiz-opt-idx="${idx}">
              <strong>${opt.label}</strong>
              <span>${opt.desc}</span>
            </button>
          `
          )
          .join('')}
      </div>
    `;

    const serviceKeys = ['mobile', 'groups', 'hotel', 'consult'];
    body.querySelectorAll('[data-quiz-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.quizData[field] = decodeURIComponent(btn.dataset.quizOpt);
        if (stepIdx === 0) {
          state.quizData.serviceKey = serviceKeys[Number(btn.dataset.quizOptIdx)] || '';
        }
        state.quizStep = Math.min(totalSteps - 1, state.quizStep + 1);
        renderQuiz();
      });
    });

    nextBtn.hidden = false;
    nextBtn.textContent = t.quiz.nextBtn;
    nextBtn.onclick = () => {
      if (!state.quizData[field]) {
        state.quizData[field] = step.options[0].value;
        if (stepIdx === 0) state.quizData.serviceKey = serviceKeys[0];
      }
      state.quizStep = Math.min(totalSteps - 1, state.quizStep + 1);
      renderQuiz();
    };
  } else if (stepIdx === 2) {
    body.innerHTML = `
      <h3 class="quiz-question">${step.question}</h3>
      <input type="text" class="quiz-input" id="quizDogInput" maxlength="200" aria-label="${escapeHtml(step.breedPlaceholder)}" placeholder="${step.breedPlaceholder}" value="${escapeHtml(state.quizData.dog)}" />
      <div class="task-chips-label">${step.tasksLabel}</div>
      <div class="task-chips">
        ${step.tasks
          .map(
            (task) => `
            <button type="button" class="task-chip ${state.quizData.tasks.includes(task) ? 'is-selected' : ''}" aria-pressed="${state.quizData.tasks.includes(task)}" data-task-chip="${encodeURIComponent(task)}">
              ${task}
            </button>
          `
          )
          .join('')}
      </div>
      <div class="quiz-calendar-wrap" id="quizCalendarWrap" hidden></div>
    `;

    document.getElementById('quizDogInput').addEventListener('input', (e) => {
      state.quizData.dog = e.target.value;
    });

    body.querySelectorAll('[data-task-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = decodeURIComponent(btn.dataset.taskChip);
        if (state.quizData.tasks.includes(val)) {
          state.quizData.tasks = state.quizData.tasks.filter((x) => x !== val);
        } else {
          state.quizData.tasks = [...state.quizData.tasks, val];
        }
        const selected = state.quizData.tasks.includes(val);
        btn.classList.toggle('is-selected', selected);
        btn.setAttribute('aria-pressed', String(selected));
      });
    });

    renderQuizCalendar();

    nextBtn.hidden = false;
    nextBtn.textContent = t.quiz.nextBtn;
    nextBtn.onclick = () => {
      state.quizStep = 3;
      renderQuiz();
    };
  } else {
    const channels = getActiveMessengers(state.lang);
    const msgText = buildQuizSummaryText();

    body.innerHTML = `
      <h3 class="quiz-question">${step.question}</h3>
      <input type="text" class="quiz-input" id="quizNameInput" maxlength="100" autocomplete="name" aria-label="${step.namePlaceholder}" placeholder="${step.namePlaceholder}" value="${escapeHtml(state.quizData.name)}" />
      <textarea class="quiz-textarea" id="quizNoteInput" maxlength="1000" rows="2" aria-label="${escapeHtml(step.notePlaceholder)}" placeholder="${step.notePlaceholder}">${escapeHtml(state.quizData.note)}</textarea>
      <div class="task-chips-label">${step.previewTitle}</div>
      <div class="msg-preview" id="quizMsgPreview">${escapeHtml(msgText)}</div>
      <form class="quiz-submit" id="quizSubmit">
        <label for="quizContact">${t.quiz.web.contact}</label>
        <input type="text" class="quiz-input" id="quizContact" maxlength="40" autocomplete="tel" value="${escapeHtml(state.replyContact)}" aria-describedby="quizNotice" />
        <p id="quizNotice">${t.quiz.web.notice}</p>
        <button type="submit" class="btn btn-primary btn-full">${t.quiz.web.submit}</button>
        <p role="status"></p>
      </form>
      <div class="task-chips-label">${step.sendHint}</div>
      <div class="messenger-grid" id="quizMessengerGrid">
        ${channels
          .map(
            (ch) => `
            <a class="msg-btn msg-btn-${ch}" data-msg-channel="${ch}" href="${buildMessengerLink(ch, msgText)}"${externalLinkAttrs(ch)}>
              ${MESSENGER_LABELS[ch]}
            </a>
          `
          )
          .join('')}
      </div>
      <button type="button" class="btn btn-outline btn-sm" id="copyQuizBtn">${step.copyBtn}</button>
    `;

    const refreshPreview = () => {
      const updated = buildQuizSummaryText();
      const preview = document.getElementById('quizMsgPreview');
      if (preview) preview.textContent = updated;
      body.querySelectorAll('[data-msg-channel]').forEach((a) => {
        a.href = buildMessengerLink(a.dataset.msgChannel, updated);
      });
    };

    document.getElementById('quizNameInput').addEventListener('input', (e) => {
      state.quizData.name = e.target.value;
      refreshPreview();
    });
    document.getElementById('quizNoteInput').addEventListener('input', (e) => {
      state.quizData.note = e.target.value;
      refreshPreview();
    });
    bindBookingForm(body, t.quiz.web);

    body.querySelectorAll('[data-msg-channel]').forEach((a) => {
      a.addEventListener('click', () => {
        trackEvent('quiz_complete', {
          channel: a.dataset.msgChannel,
          service: state.quizData.service || 'unspecified',
          location: state.quizData.location || 'unspecified',
        });
      });
    });

    const copyBtn = document.getElementById('copyQuizBtn');
    copyBtn.addEventListener('click', async () => {
      trackEvent('quiz_complete', {
        channel: 'clipboard',
        service: state.quizData.service || 'unspecified',
      });
      try {
        await navigator.clipboard.writeText(buildQuizSummaryText());
        copyBtn.textContent = step.copiedBtn;
        setTimeout(() => {
          copyBtn.textContent = step.copyBtn;
        }, 2000);
      } catch {
        // fallback ignored
      }
    });

    nextBtn.hidden = false;
    nextBtn.textContent = t.quiz.resetBtn;
    nextBtn.onclick = () => {
      state.quizStep = 0;
      state.submission = null;
      state.replyContact = '';
      state.quizData = { service: '', serviceKey: '', location: '', dog: '', tasks: [], name: '', note: '', checkIn: '', checkOut: '' };
      renderHotelCalendar();
      renderQuiz();
    };
  }
}

function renderFaq() {
  const t = getT();
  const list = document.getElementById('faqList');
  if (!list) return;

  list.innerHTML = t.faq.items
    .map(
      (item, idx) => `
      <div class="faq-item ${idx === state.openFaqIdx ? 'is-open' : ''}">
        <button type="button" class="faq-trigger" aria-expanded="${idx === state.openFaqIdx}" data-faq-idx="${idx}">
          <span>${item.q}</span>
          <span class="faq-plus" aria-hidden="true">+</span>
        </button>
        <p class="faq-answer" ${idx === state.openFaqIdx ? '' : 'hidden'}>${item.a}</p>
      </div>
    `
    )
    .join('');

  list.querySelectorAll('[data-faq-idx]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.faqIdx);
      state.openFaqIdx = state.openFaqIdx === idx ? -1 : idx;
      list.querySelectorAll('[data-faq-idx]').forEach((trigger) => {
        const open = Number(trigger.dataset.faqIdx) === state.openFaqIdx;
        trigger.setAttribute('aria-expanded', String(open));
        trigger.parentElement.classList.toggle('is-open', open);
        trigger.nextElementSibling.hidden = !open;
      });
    });
  });
}

function renderMessengerBars() {
  const t = getT();
  const channels = getActiveMessengers(state.lang);
  const defaultMsg = t.quiz.msgHeader;

  const floatingBar = document.getElementById('floatingBar');
  if (floatingBar) {
    floatingBar.innerHTML = `
      <span class="floating-label">${t.floatingBar.label}</span>
      ${channels
        .map(
          (ch) => `
          <a class="floating-chip msg-btn-${ch}" href="${buildMessengerLink(ch, defaultMsg)}"${externalLinkAttrs(ch)}>
            ${MESSENGER_SHORT[ch]}
          </a>
        `
        )
        .join('')}
    `;
  }

  const footerMessengers = document.getElementById('footerMessengers');
  if (footerMessengers) {
    footerMessengers.innerHTML = channels
      .map(
        (ch) => `
        <a href="${buildMessengerLink(ch, defaultMsg)}"${externalLinkAttrs(ch)}>${MESSENGER_SHORT[ch]}</a>
      `
      )
      .join('');
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderAll() {
  renderStaticI18n();
  renderCurrency();
  renderHeroFunnels();
  renderStats();
  renderAbout();
  renderServices();
  renderGallery();
  renderHotelDeep();
  renderMethod();
  renderPricing();
  renderCoverageAndReviews();
  renderQuiz();
  renderFaq();
  renderMessengerBars();
}

function bindGlobalControls() {
  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.lang;
      if (!Object.hasOwn(TRANSLATIONS, lang) || lang === state.lang) return;
      state.lang = lang;
      safeStorageSet('terrak9_lang', lang);
      const targetPath = lang === 'ru' ? '/' : `/${lang}/`;
      if (window.location.pathname !== targetPath && window.history?.replaceState) {
        window.history.replaceState(null, '', targetPath + window.location.hash);
      }
      state.quizData.service = '';
      state.quizData.serviceKey = '';
      state.quizData.location = '';
      state.quizData.tasks = [];
      state.quizStep = 0;
      renderAll();
    });
  });

  document.addEventListener('click', (e) => {
    const link = e.target.closest('a[href]');
    if (!link) return;
    const href = link.getAttribute('href') || '';
    if (href.includes('t.me/')) trackEvent('messenger_click', { channel: 'telegram' });
    else if (href.includes('wa.me/')) trackEvent('messenger_click', { channel: 'whatsapp' });
    else if (href.startsWith('viber://')) trackEvent('messenger_click', { channel: 'viber' });
    else if (href.includes('instagram.com/')) trackEvent('messenger_click', { channel: 'instagram' });
  });

  document.querySelectorAll('[data-currency]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.currency === btn.dataset.currency) return;
      state.currency = btn.dataset.currency;
      safeStorageSet('terrak9_currency', state.currency);
      renderCurrency();
      renderServicePrice();
      renderPricing();
      syncCalendarsUI();
    });
  });

  const clubToggle = document.getElementById('clubDiscountToggle');
  if (clubToggle) {
    clubToggle.addEventListener('click', () => {
      state.clubDiscount = !state.clubDiscount;
      renderPricing();
      syncCalendarsUI();
    });
  }

  const menuToggle = document.getElementById('mobileMenuToggle');
  const drawer = document.getElementById('mobileDrawer');
  if (menuToggle && drawer) {
    menuToggle.addEventListener('click', () => {
      const isOpen = !drawer.hidden;
      drawer.hidden = isOpen;
      menuToggle.setAttribute('aria-expanded', String(!isOpen));
    });

    drawer.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => {
        drawer.hidden = true;
        menuToggle.setAttribute('aria-expanded', 'false');
      });
    });
  }
}

function initScrollReveal() {
  const els = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
  );
  els.forEach((el) => io.observe(el));
}

initAnalytics();
renderAll();
bindGlobalControls();
initScrollReveal();
