import {
  SITE_CONFIG,
  getActiveMessengers,
  formatMoney,
  formatSecondaryMoney,
  buildMessengerLink,
} from './config.js';
import { TRANSLATIONS } from './i18n.js';
import { normalizeContact, QUIZ_SERVICE_KEYS } from './booking.js';
import { HOTEL_TIERS, hotelRate, hotelDiscount } from './pricing.js';
import { animate, inView, stagger } from './motion.js';

const SERVICE_IMAGES = {
  mobile: '/assets/real/shepherd-park.jpg',
  groups: '/assets/real/plyusha-frisbee-enhanced.jpg',
  hotel: '/assets/mini-hotel.jpg',
};

const SERVICE_PRICE_KEYS = { mobile: 'singleSession', groups: 'groupSingle', hotel: 'hotelDay' };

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
  currency: safeStorageGet('terrak9_currency') === 'EUR' ? 'EUR' : 'RSD',
  hotelTier: 'first',
  activeService: 'mobile',
  activeInstaFilter: 'all',
  activeScheduleIdx: 0,
  quizStep: 0,
  replyContact: '',
  submissions: new Map(),
  calendarView: {
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
  },
  quizData: createQuizData(),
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

function trackEvent(eventName, params = {}) {
  window.LVTracking?.trackEvent(eventName, { lang: state.lang, ...params });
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
    const active = btn.dataset.currency === state.currency;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('[data-funnel-price]').forEach((el) => {
    const { id, from, unit } = getT().hero.funnels.find((item) => item.id === el.dataset.funnelPrice);
    const amount = formatMoney(SITE_CONFIG.prices[SERVICE_PRICE_KEYS[id]], state.currency, state.lang);
    el.textContent = `${from ? from + ' ' : ''}${amount} / ${unit}`;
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

  for (const [attribute, selector, key] of [
    ['aria-label', '[data-i18n-label]', 'i18nLabel'],
    ['alt', '[data-i18n-alt]', 'i18nAlt'],
  ]) {
    document.querySelectorAll(selector).forEach((el) => {
      const value = resolvePath(t, el.dataset[key]);
      if (typeof value === 'string') el.setAttribute(attribute, value);
    });
  }

  document.querySelectorAll('[data-lang]').forEach((btn) => {
    const active = btn.dataset.lang === state.lang;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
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
  const { ui, quiz } = getT();
  const card = document.getElementById('directContactsCard');
  if (card) {
    card.innerHTML = `
      <h3 class="direct-heading">${ui.directContact}</h3>
      <div class="direct-messengers">${messengerLinks()}</div>
      ${hasPhone ? `<a href="tel:+${SITE_CONFIG.phoneRaw}" class="direct-value">${SITE_CONFIG.phoneDisplay}</a>` : ''}
    `;
  }

  const footerList = document.getElementById('footerContactList');
  if (footerList) {
    const items = [
      `<li><a href="${buildMessengerLink('telegram', quiz.msgHeader)}" target="_blank" rel="noopener noreferrer">Telegram: @${SITE_CONFIG.telegramUsername}</a></li>`,
      `<li><a href="${SITE_CONFIG.telegramGroupUrl}" target="_blank" rel="noopener noreferrer">${ui.telegramGroup} · ${SITE_CONFIG.telegramGroupHandle}</a></li>`,
      `<li><a href="${SITE_CONFIG.instagramUrl}" target="_blank" rel="noopener noreferrer">Instagram: ${SITE_CONFIG.instagramHandle}</a></li>`,
      `<li><a href="${SITE_CONFIG.facebookGroupUrl}" target="_blank" rel="noopener noreferrer">${ui.facebookGroup}</a></li>`,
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
      <button type="button" class="funnel-card" data-jump-service="${f.id}" aria-controls="servicePanel">
        <span>
          <span class="funnel-title">${f.title}</span>
          <span class="funnel-sub" data-funnel-price="${f.id}"></span>
        </span>
        <span class="funnel-arrow" aria-hidden="true">→</span>
      </button>
    `
    )
    .join('');

  container.querySelectorAll('[data-jump-service]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectService(btn.dataset.jumpService);
      document.querySelector('#serviceTabs [aria-selected="true"]')?.focus({ preventScroll: true });
      document.getElementById('services')?.scrollIntoView();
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
    tab.tabIndex = active ? 0 : -1;
  });
  document.getElementById('servicePanel')?.setAttribute('aria-labelledby', selected.id);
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
      <button type="button" role="tab" id="service-tab-${tab.id}" aria-controls="servicePanel" class="service-tab" data-service-tab="${tab.id}">
        ${tab.label}
      </button>
    `
    )
    .join('');

  const tabs = Array.from(tabsEl.querySelectorAll('[data-service-tab]'));
  updateTabs(tabsEl, tabs.find((btn) => btn.dataset.serviceTab === state.activeService));
  tabs.forEach((btn, index) => {
    btn.addEventListener('click', () => selectService(btn.dataset.serviceTab));
    btn.addEventListener('keydown', (event) => {
      const last = tabs.length - 1;
      const destinations = {
        ArrowLeft: index === 0 ? last : index - 1,
        ArrowRight: index === last ? 0 : index + 1,
        Home: 0,
        End: last,
      };
      if (!Object.hasOwn(destinations, event.key)) return;
      event.preventDefault();
      const next = tabs[destinations[event.key]];
      selectService(next.dataset.serviceTab);
      next.focus();
    });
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

const galleryPosts = SITE_CONFIG.gallery;
const watchablePosts = galleryPosts.filter(post => post.video);
const galleryKind = post => post.video || post.type === 'reel' ? 'video' : 'photo';
const galleryPlatform = post => post.url.startsWith('https://t.me/') ? 'Telegram' : 'Instagram';

function renderGallery() {
  const t = getT().instagram;
  const posts = galleryPosts;
  const grid = document.getElementById('instaGrid');
  const filters = document.getElementById('instaFilters');
  const matches = (post, key) => key === 'all' || post.category === key || galleryKind(post) === key;
  let selection;

  filters.setAttribute('aria-label', t.title);
  filters.innerHTML = t.filters.map(({ id, label }) => `
    <button class="service-tab" type="button" data-insta-filter="${id}">
      ${label} <small>${posts.filter(post => matches(post, id)).length}</small>
    </button>`).join('');
  grid.innerHTML = posts.map((post, i) => {
    const srcset = avifSrcset(post.image);
    const video = galleryKind(post) === 'video';
    return `<button type="button" class="insta-card" data-index="${i}" aria-haspopup="dialog">
      <span class="insta-card-media">
        <picture>
          ${srcset ? `<source type="image/avif" srcset="${srcset}" sizes="auto, (max-width: 479px) 100vw, (max-width: 900px) 50vw, 390px">` : ''}
          <img src="${post.image}" alt="" loading="lazy" decoding="async">
        </picture>
        <span class="media-type">${galleryPlatform(post)}${video ? ' · ' + (post.duration || t.video) : ''}</span>
        ${video ? '<span aria-hidden="true" class="play-icon"></span>' : ''}
      </span>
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
  grid.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    openGalleryViewer(selection, selection.indexOf(posts[button.dataset.index]), button);
  };
}

function bindGalleryViewer() {
  const viewer = document.getElementById('mediaViewer');
  const stage = document.getElementById('viewerStage');
  const title = document.getElementById('viewerTitle');
  const link = document.getElementById('viewerLink');
  const close = document.getElementById('viewerClose');
  const prev = document.getElementById('viewerPrev');
  const next = document.getElementById('viewerNext');
  const watch = document.getElementById('watchSession');
  let selection;
  let index;
  let opener;

  function clearStage() {
    const video = stage.querySelector('video');
    stage.replaceChildren();
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
  }

  function poster(post, label) {
    const picture = document.createElement('picture');
    if (avifSrcset(post.image)) {
      const source = document.createElement('source');
      source.type = 'image/avif';
      source.srcset = post.image.replace(/\.jpg$/i, '.avif');
      picture.append(source);
    }
    const image = new Image();
    image.alt = label;
    image.src = post.image;
    picture.append(image);
    return picture;
  }

  function showPoster(post, label, message) {
    const note = document.createElement('p');
    note.className = 'viewer-fallback';
    note.setAttribute('role', 'status');
    note.textContent = message;
    stage.replaceChildren(poster(post, label), note);
  }

  function show(position, trigger) {
    if (!selection.length) return;
    const t = getT().instagram;
    index = (position + selection.length) % selection.length;
    const post = selection[index];
    const label = post.title[state.lang];
    document.getElementById('viewerPosition').textContent = (index + 1) + ' / ' + selection.length;
    title.textContent = label;
    link.href = post.url;
    link.textContent = t.openSource.replace('{platform}', galleryPlatform(post)) + ' ↗';
    clearStage();
    if (!viewer.open) {
      opener = trigger;
      close.setAttribute('aria-label', t.close);
      prev.setAttribute('aria-label', t.prev);
      next.setAttribute('aria-label', t.next);
      viewer.showModal();
      close.focus();
    }
    if (post.video) {
      const video = document.createElement('video');
      video.controls = video.playsInline = true;
      video.preload = 'none';
      video.setAttribute('aria-label', label);
      video.poster = post.image;
      video.addEventListener('error', () => {
        if (stage.contains(video)) showPoster(post, label, t.unavailable);
      }, { once: true });
      video.src = post.video;
      stage.append(video);
      video.play().catch(error => {
        if (error.name === 'NotSupportedError' && stage.contains(video)) {
          showPoster(post, label, t.unavailable);
        }
      });
    } else if (post.type === 'reel') {
      showPoster(post, label, t.externalVideo);
    } else {
      stage.append(poster(post, label));
    }
  }
  function open(posts, position, trigger) {
    selection = posts;
    show(position, trigger);
  }
  watch.hidden = !watchablePosts.length;
  watch.setAttribute('aria-haspopup', 'dialog');
  const duration = watch.querySelector('small');
  duration.textContent = watchablePosts[0]?.duration || '';
  duration.hidden = !duration.textContent;
  watch.onclick = () => open(watchablePosts, 0, watch);
  close.onclick = () => viewer.close();
  viewer.onclick = event => { if (event.target === viewer) viewer.close(); };
  viewer.onclose = () => {
    if (viewer.open) return;
    clearStage();
    opener?.focus({ preventScroll: true });
  };
  prev.onclick = () => show(index - 1);
  next.onclick = () => show(index + 1);
  viewer.onkeydown = event => {
    if (event.target.tagName === 'VIDEO') return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      show(index + (event.key === 'ArrowLeft' ? -1 : 1));
    }
  };
  return open;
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
  return hotelRate(state.hotelTier);
}

function renderHotelTierControl() {
  const { hotelTierLabel, hotelTiers } = getT().pricing;
  return `<label class="hotel-tier-control"><span>${escapeHtml(hotelTierLabel)}</span>
    <select data-hotel-tier>${HOTEL_TIERS.map(tier => `<option value="${tier}"${state.hotelTier === tier ? ' selected' : ''}>${escapeHtml(hotelTiers[tier])}</option>`).join('')}</select>
  </label>`;
}

function getHotelEstimateText() {
  const { checkIn, checkOut } = state.quizData;
  const nights = diffNights(checkIn, checkOut);
  const tier = getT().pricing.hotelTiers[state.hotelTier];
  const amount = formatMoney((nights || 1) * hotelRate(state.hotelTier), 'RSD', state.lang);
  const rate = nights ? amount : `${amount} / ${getT().hero.funnels.find(item => item.id === 'hotel').unit}`;
  return `${getT().calendar.estimateLabel}: ${rate} · ${tier}`;
}

function isHotelSelected() {
  return state.quizData.serviceKey === 'hotel';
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
      ${renderHotelTierControl()}
      <p class="cal-rate-note">${escapeHtml(c.rateNote)} (${escapeHtml(formatMoney(nightly, state.currency, state.lang))})</p>
      <div class="cal-actions">
        ${showCta ? `<button type="button" class="btn btn-primary" data-cal-book>${escapeHtml(nights > 0 ? c.bookBtn : c.bookBtnDefault)}</button>` : ''}
        <button type="button" class="btn btn-outline btn-sm" data-cal-clear${hasAny ? '' : ' hidden'}>${escapeHtml(c.clearBtn)}</button>
      </div>
    </div>
  `;
}

function bindCalendarEvents(root) {
  const restoreFocus = (selector, preventScroll = true) => {
    const target = root.querySelector(selector) ||
      root.querySelector('[data-cal-nav]:enabled');
    target?.focus({ preventScroll });
  };
  root.querySelectorAll('[data-cal-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const direction = Number(btn.dataset.calNav);
      shiftCalendarMonth(direction);
      restoreFocus(`[data-cal-nav="${direction}"]:enabled`);
    });
  });
  root.querySelectorAll('[data-cal-date]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const iso = btn.dataset.calDate;
      handleCalendarDaySelect(iso);
      restoreFocus(`[data-cal-date="${iso}"]`);
    });
  });
  root.querySelector('[data-cal-clear]')?.addEventListener('click', () => {
    clearCalendarDates();
    restoreFocus('[data-cal-date]:enabled', false);
  });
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
    </div>
    <div class="hotel-cal-grid-wrap">
      ${buildCalendarGridHtml()}
    </div>
    ${buildCalendarSummaryHtml(true)}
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

  const tierControl = document.getElementById('pricingHotelTier');
  if (tierControl) tierControl.innerHTML = renderHotelTierControl();

  grid.innerHTML = t.pricing.cards
    .map((card) => {
      const baseRsd = SITE_CONFIG.prices[card.priceKey];
      const isHotelDiscounted = card.id === 'hotel' && hotelDiscount(state.hotelTier) > 0;
      const finalRsd = card.id === 'hotel' ? hotelRate(state.hotelTier) : baseRsd;
      const mainMoney = formatMoney(finalRsd, state.currency, state.lang);
      const oldMoney = isHotelDiscounted
        ? `<span class="price-old">${formatMoney(baseRsd, state.currency, state.lang)}</span>`
        : '';
      const secMoney = formatSecondaryMoney(finalRsd, state.currency, state.lang);
      const extraHtml = isHotelDiscounted
        ? `<div class="price-extra">${escapeHtml(t.pricing.hotelTiers[state.hotelTier])}</div>`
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
      scrollToBooking();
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
            <span role="img" aria-label="${escapeHtml(t.ui.fiveStars)}">★★★★★</span>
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

function createQuizData() {
  return {
    serviceKey: '',
    locationIndex: null,
    taskIndexes: [],
    dog: '',
    name: '',
    note: '',
    checkIn: '',
    checkOut: '',
  };
}

function getQuizAnswers(quiz = getT().quiz) {
  const { serviceKey, locationIndex, taskIndexes } = state.quizData;
  return {
    service: quiz.steps[0].options[QUIZ_SERVICE_KEYS.indexOf(serviceKey)]?.value ?? '',
    location: quiz.steps[1].options[locationIndex]?.value ?? '',
    tasks: taskIndexes.map((index) => quiz.steps[2].tasks[index]),
  };
}

function buildQuizSummaryText() {
  const t = getT();
  const f = t.quiz.msgFields;
  const d = state.quizData;
  const { service, location, tasks } = getQuizAnswers(t.quiz);
  const lines = [t.quiz.msgHeader];
  if (service) lines.push(`• ${f.service}: ${service}`);
  if (location) lines.push(`• ${f.location}: ${location}`);
  const datesText = isHotelSelected() ? formatDatesRangeText() : '';
  if (datesText) lines.push(`• ${f.dates}: ${datesText}`);
  if (isHotelSelected()) lines.push(`• ${getHotelEstimateText()}`);
  if (d.dog) lines.push(`• ${f.dog}: ${d.dog}`);
  if (tasks.length) lines.push(`• ${f.tasks}: ${tasks.join(', ')}`);
  if (d.name) lines.push(`• ${f.name}: ${d.name}`);
  if (d.note) lines.push(`• ${f.note}: ${d.note}`);
  lines.push(`• ${f.lang}: ${state.lang.toUpperCase()}`);
  return lines.join('\n');
}

function jumpToQuizWithService(serviceId) {
  trackEvent('select_service', { service: serviceId });
  state.quizData.serviceKey = QUIZ_SERVICE_KEYS.includes(serviceId) ? serviceId : QUIZ_SERVICE_KEYS[0];
  state.quizStep = 1;
  renderQuiz();
  document.querySelector('#quizBody .quiz-question')?.focus({ preventScroll: true });
  scrollToBooking();
}

function bindBookingForm(body, labels) {
  const form = body.querySelector('#quizSubmit');
  const contact = form.querySelector('#quizContact');
  const button = form.querySelector('button');
  const status = form.querySelector('[role="status"]');
  const buildSubmissionNote = () => {
    const parts = [];
    const datesText = isHotelSelected() ? formatDatesRangeText() : '';
    if (datesText) parts.push(`${getT().quiz.msgFields.dates}: ${datesText}`);
    if (isHotelSelected()) parts.push(getHotelEstimateText());
    if (state.quizData.note.trim()) parts.push(state.quizData.note.trim());
    return parts.join('\n');
  };
  const formData = () => ({
    ...getQuizAnswers(),
    serviceKey: state.quizData.serviceKey,
    dog: state.quizData.dog,
    name: state.quizData.name,
    note: buildSubmissionNote(),
    lang: state.lang,
    contact: normalizeContact(state.replyContact),
  });
  const snapshot = () => {
    const { serviceKey, locationIndex, taskIndexes, dog, name, note, checkIn, checkOut } = state.quizData;
    return JSON.stringify([
      serviceKey, locationIndex, [...taskIndexes].sort((a, b) => a - b), dog.trim(), name.trim(), note.trim(),
      normalizeContact(state.replyContact), isHotelSelected() ? [checkIn, checkOut, state.hotelTier] : [],
    ]);
  };
  const update = () => {
    const phase = state.submissions.get(snapshot())?.phase;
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
    if (buildSubmissionNote().length > 1000) {
      status.textContent = labels.noteTooLong;
      body.querySelector('#quizNoteInput').focus();
      return;
    }
    state.replyContact = contact.value;
    const current = snapshot();
    let attempt = state.submissions.get(current);
    // Retry the same localized payload and ID after a language switch or a lost response.
    if (!attempt) {
      attempt = { payload: { ...formData(), id: crypto.randomUUID() } };
      state.submissions.set(current, attempt);
    }
    attempt.phase = 'sending';
    update();
    try {
      const response = await fetch('/api/booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(attempt.payload),
        signal: AbortSignal.timeout(15000),
      });
      if (response.status === 429) attempt.phase = 'limited';
      else if (response.ok && (await response.json()).ok === true) {
        attempt.phase = 'sent';
        trackEvent('generate_lead', { service: attempt.payload.service, location: attempt.payload.location });
      }
      else attempt.phase = 'failed';
    } catch {
      attempt.phase = 'failed';
    }
    refreshBookingStatus?.();
  });
}

// The user may go back and reopen step four while a request is pending.
let refreshBookingStatus;
function renderQuiz({ focus = false } = {}) {
  refreshBookingStatus = null;
  const t = getT();
  const stepIdx = state.quizStep;
  const totalSteps = t.quiz.steps.length;
  const step = t.quiz.steps[stepIdx];

  document.getElementById('quizStepCounter').textContent = `${t.quiz.stepLabel} ${stepIdx + 1} ${t.quiz.ofLabel} ${totalSteps}`;
  document.getElementById('quizProgressFill').style.width = `${((stepIdx + 1) / totalSteps) * 100}%`;
  document.getElementById('stepNames').innerHTML = t.quiz.stepNames.map((name, index) =>
    `<li${index === stepIdx ? ' aria-current="step"' : ''}>${escapeHtml(name)}</li>`
  ).join('');

  const body = document.getElementById('quizBody');
  const backBtn = document.getElementById('quizBackBtn');
  const nextBtn = document.getElementById('quizNextBtn');
  const heading = `<h3 class="quiz-question" tabindex="-1">${escapeHtml(step.question)}</h3>`;

  backBtn.textContent = t.quiz.backBtn;
  backBtn.hidden = stepIdx === 0;
  backBtn.onclick = () => {
    state.quizStep = Math.max(0, state.quizStep - 1);
    renderQuiz({ focus: true });
  };

  if (stepIdx === 0 || stepIdx === 1) {
    const isServiceStep = stepIdx === 0;
    const field = isServiceStep ? 'serviceKey' : 'locationIndex';
    const optionKey = (index) => isServiceStep ? QUIZ_SERVICE_KEYS[index] : index;
    body.innerHTML = `
      ${heading}
      <div class="quiz-options">
        ${step.options
          .map((opt, index) => {
            const active = state.quizData[field] === optionKey(index);
            return `
            <button type="button" class="quiz-opt${active ? ' is-selected' : ''}"${active ? ' aria-current="true"' : ''} data-quiz-opt="${optionKey(index)}" data-quiz-opt-idx="${index}">
              <strong>${opt.label}</strong>
              <span>${opt.desc}</span>
            </button>`;
          })
          .join('')}
      </div>
    `;

    const advance = () => {
      state.quizStep = stepIdx + 1;
      renderQuiz({ focus: true });
    };
    body.querySelectorAll('[data-quiz-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.quizData[field] = optionKey(Number(btn.dataset.quizOptIdx));
        advance();
      });
    });

    nextBtn.hidden = false;
    nextBtn.textContent = t.quiz.nextBtn;
    nextBtn.onclick = () => {
      if (state.quizData[field] === '' || state.quizData[field] === null) {
        state.quizData[field] = optionKey(0);
      }
      advance();
    };
  } else if (stepIdx === 2) {
    body.innerHTML = `
      ${heading}
      <label class="quiz-field-label" for="quizDogInput">${escapeHtml(t.quiz.dogLabel)}</label>
      <input type="text" class="quiz-input" id="quizDogInput" maxlength="200" placeholder="${escapeHtml(step.breedPlaceholder)}" value="${escapeHtml(state.quizData.dog)}" />
      <div class="task-chips-label">${step.tasksLabel}</div>
      <div class="task-chips">
        ${step.tasks
          .map((task, index) => {
            const selected = state.quizData.taskIndexes.includes(index);
            return `
              <button type="button" class="task-chip${selected ? ' is-selected' : ''}" aria-pressed="${selected}" data-task-chip="${index}">
                ${escapeHtml(task)}
              </button>`;
          })
          .join('')}
      </div>
      <div class="quiz-calendar-wrap" id="quizCalendarWrap" hidden></div>
    `;

    document.getElementById('quizDogInput').addEventListener('input', (e) => {
      state.quizData.dog = e.target.value;
    });

    body.querySelectorAll('[data-task-chip]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const index = Number(btn.dataset.taskChip);
        const indexes = state.quizData.taskIndexes;
        const selected = !indexes.includes(index);
        state.quizData.taskIndexes = selected ? [...indexes, index] : indexes.filter((task) => task !== index);
        btn.classList.toggle('is-selected', selected);
        btn.setAttribute('aria-pressed', String(selected));
      });
    });

    renderQuizCalendar();

    nextBtn.hidden = false;
    nextBtn.textContent = t.quiz.nextBtn;
    nextBtn.onclick = () => {
      state.quizStep = 3;
      renderQuiz({ focus: true });
    };
  } else {
    const channels = getActiveMessengers(state.lang);
    const msgText = buildQuizSummaryText();

    body.innerHTML = `
      ${heading}
      <label class="quiz-field-label" for="quizNameInput">${escapeHtml(t.quiz.nameLabel)}</label>
      <input type="text" class="quiz-input" id="quizNameInput" maxlength="100" autocomplete="name" placeholder="${escapeHtml(step.namePlaceholder)}" value="${escapeHtml(state.quizData.name)}" />
      <label class="quiz-field-label" for="quizNoteInput">${escapeHtml(t.quiz.noteLabel)}</label>
      <textarea class="quiz-textarea" id="quizNoteInput" maxlength="1000" rows="2" placeholder="${escapeHtml(step.notePlaceholder)}">${escapeHtml(state.quizData.note)}</textarea>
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
        const { service, location } = getQuizAnswers();
        trackEvent('quiz_messenger_open', {
          channel: a.dataset.msgChannel,
          service: service || 'unspecified',
          location: location || 'unspecified',
        });
      });
    });

    const copyBtn = document.getElementById('copyQuizBtn');
    copyBtn.addEventListener('click', async () => {
      trackEvent('quiz_complete', {
        channel: 'clipboard',
        service: getQuizAnswers().service || 'unspecified',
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
      state.submissions.clear();
      state.replyContact = '';
      state.quizData = createQuizData();
      renderHotelCalendar();
      renderQuiz({ focus: true });
    };
  }
  if (focus) {
    const question = body.querySelector('.quiz-question');
    question.focus({ preventScroll: true });
    const rect = question.getBoundingClientRect();
    const headerBottom = document.querySelector('.site-header')?.getBoundingClientRect().bottom ?? 0;
    if (rect.top < headerBottom || rect.bottom > window.innerHeight) {
      question.scrollIntoView({ block: 'center', behavior: 'instant' });
    }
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

function messengerLinks() {
  const message = getT().quiz.msgHeader;
  return getActiveMessengers(state.lang).map(
    (channel) => `<a href="${buildMessengerLink(channel, message)}"${externalLinkAttrs(channel)}>${MESSENGER_SHORT[channel]}</a>`
  ).join('');
}

function renderFooterMessengers() {
  const footer = document.getElementById('footerMessengers');
  if (footer) footer.innerHTML = messengerLinks();
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const deferredSections = new Map([
  [document.getElementById('instagram'), renderGallery],
  [document.getElementById('location'), renderCoverageAndReviews],
  [document.getElementById('faq'), renderFaq],
]);
const renderedSections = new Set();
let sectionsObserver;

function renderSectionsThrough(target) {
  if (!target) return false;
  let changed = false;
  for (const [section, render] of deferredSections) {
    if (renderedSections.has(section)) continue;
    const position = target.compareDocumentPosition(section);
    if (section !== target && !(position & Node.DOCUMENT_POSITION_PRECEDING)) continue;
    render();
    renderedSections.add(section);
    sectionsObserver?.unobserve(section);
    changed = true;
  }
  return changed;
}

function scrollToBooking() {
  const booking = document.getElementById('booking');
  renderSectionsThrough(booking);
  booking.scrollIntoView();
}

function anchorTarget(hash) {
  try {
    return hash ? document.getElementById(decodeURIComponent(hash.slice(1))) : null;
  } catch {
    return null;
  }
}

function initDeferredSections() {
  if ('IntersectionObserver' in window) {
    sectionsObserver = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) renderSectionsThrough(entry.target);
      });
    }, { rootMargin: '640px 0px' });
    deferredSections.forEach((_, section) => sectionsObserver.observe(section));
  } else {
    renderSectionsThrough(document.getElementById('faq'));
  }

  // Fill earlier sections before native anchor navigation computes the scroll offset.
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = event.target.closest('a[href^="#"]');
    if (link) renderSectionsThrough(anchorTarget(link.hash));
  }, { capture: true });

  window.addEventListener('hashchange', () => {
    const target = anchorTarget(location.hash);
    if (renderSectionsThrough(target)) target.scrollIntoView({ behavior: 'instant' });
  });
  const initialTarget = anchorTarget(location.hash);
  if (initialTarget) {
    renderSectionsThrough(initialTarget);
    initialTarget.scrollIntoView({ behavior: 'instant' });
  }
}

function renderAll() {
  renderStaticI18n();
  renderHeroFunnels();
  renderCurrency();
  renderStats();
  renderAbout();
  renderServices();
  renderHotelDeep();
  renderMethod();
  renderPricing();
  renderQuiz();
  renderFooterMessengers();
  renderedSections.forEach(section => deferredSections.get(section)());
}

function bindGlobalControls() {
  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lang = btn.dataset.lang;
      if (!Object.hasOwn(TRANSLATIONS, lang) || lang === state.lang) return;
      state.lang = lang;
      safeStorageSet('terrak9_lang', lang);
      const targetPath = lang === 'ru' ? '/' : `/${lang}/`;
      const url = new URL(location.href);
      url.pathname = targetPath;
      url.searchParams.delete('lang');
      window.history.replaceState(null, '', url);
      renderAll();
    });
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

  document.addEventListener('change', event => {
    const select = event.target.closest('[data-hotel-tier]');
    if (!select || !HOTEL_TIERS.includes(select.value) || state.hotelTier === select.value) return;
    const container = select.closest('#pricingHotelTier, #hotelCalendarCard, #quizCalendarWrap');
    state.hotelTier = select.value;
    renderPricing();
    syncCalendarsUI();
    container?.querySelector('[data-hotel-tier]')?.focus({ preventScroll: true });
  });

  const menuToggle = document.getElementById('mobileMenuToggle');
  const drawer = document.getElementById('mobileDrawer');
  if (menuToggle && drawer) {
    const setMenuOpen = (open) => {
      drawer.hidden = !open;
      menuToggle.setAttribute('aria-expanded', String(open));
    };
    menuToggle.addEventListener('click', () => setMenuOpen(drawer.hidden));

    drawer.querySelectorAll('a').forEach((a) => {
      a.addEventListener('click', () => {
        setMenuOpen(false);
        const target = document.getElementById(a.hash.slice(1));
        if (target) {
          target.tabIndex = -1;
          target.focus({ preventScroll: true });
        }
      });
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || drawer.hidden || document.querySelector('dialog[open]')) return;
      setMenuOpen(false);
      menuToggle.focus();
    });
    matchMedia('(max-width: 1120px)').addEventListener('change', (event) => {
      if (event.matches || drawer.hidden) return;
      if (drawer.contains(document.activeElement)) document.querySelector('.main-nav a')?.focus();
      setMenuOpen(false);
    });
  }
}

const MOTION_EASE = [0.22, 1, 0.36, 1];
const STAGGER_GROUPS = '.about-grid, .method-grid, .pricing-grid, .coverage-layout';

function prefersReducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Hides targets, plays the animation, then removes inline styles so CSS stays in charge.
function playMotion(targets, keyframes, options) {
  const list = [...targets];
  if (!list.length) return;
  const cleanup = () => list.forEach((el) => {
    el.style.opacity = '';
    el.style.transform = '';
  });
  list.forEach((el) => { el.style.opacity = '0'; });
  try {
    Promise.resolve(animate(list, keyframes, { ease: MOTION_EASE, ...options }).finished).then(cleanup, cleanup);
  } catch {
    cleanup();
  }
}

function initScrollReveal() {
  const els = [...document.querySelectorAll('.reveal')];
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    els.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  document.documentElement.classList.add('motion');
  const seen = new WeakSet();
  inView(els, (el) => {
    if (seen.has(el)) return;
    seen.add(el);
    el.classList.add('is-visible');
    if (el.matches(STAGGER_GROUPS) && el.children.length) {
      playMotion(el.children, { opacity: [0, 1], transform: ['translateY(24px)', 'translateY(0px)'] },
        { duration: 0.7, delay: stagger(0.08) });
    } else {
      playMotion([el], { opacity: [0, 1], transform: ['translateY(24px)', 'translateY(0px)'] },
        { duration: 0.75 });
    }
  }, { amount: 0.08, margin: '0px 0px -30px 0px' });
}

function initHeroEntrance() {
  if (prefersReducedMotion()) return;
  playMotion(document.querySelectorAll('.hero-copy > *'),
    { opacity: [0, 1], transform: ['translateY(20px)', 'translateY(0px)'] },
    { duration: 0.8, delay: stagger(0.09) });
  const photo = document.querySelector('.hero-photo-frame');
  if (photo) {
    playMotion([photo], { opacity: [0, 1], transform: ['scale(1.04)', 'scale(1)'] },
      { duration: 1.1, delay: 0.15 });
  }
}

const openGalleryViewer = bindGalleryViewer();
renderAll();
bindGlobalControls();
document.documentElement.classList.add('js');
initDeferredSections();
initScrollReveal();
initHeroEntrance();
