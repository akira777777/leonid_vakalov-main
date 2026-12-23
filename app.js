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

const state = {
  lang: detectInitialLang(),
  currency: localStorage.getItem('terrak9_currency') || 'RSD',
  clubDiscount: false,
  activeService: 'mobile',
  activeInstaFilter: 'all',
  activeScheduleIdx: 0,
  quizStep: 0,
  replyContact: '',
  submission: null,
  quizData: {
    service: '',
    location: '',
    dog: '',
    tasks: [],
    name: '',
    note: '',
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
  const saved = localStorage.getItem('terrak9_lang');
  if (Object.hasOwn(TRANSLATIONS, saved)) return saved;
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
    if (price !== undefined) el.textContent = formatMoney(price, state.currency);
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
    heroDirectBtn.href = buildMessengerLink(primaryChannel, t.quiz.msgHeader);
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
    (_, key) => formatMoney(SITE_CONFIG.prices[keys[key]], state.currency)
  );
}

function renderInstagram() {
  const t = getT();
  const filtersEl = document.getElementById('instaFilters');
  const gridEl = document.getElementById('instaGrid');
  if (!filtersEl || !gridEl) return;

  filtersEl.innerHTML = t.instagram.filters
    .map(
      (f) => `
      <button type="button" role="tab" aria-selected="${f.id === state.activeInstaFilter}" class="service-tab ${f.id === state.activeInstaFilter ? 'is-active' : ''}" data-insta-filter="${f.id}">
        ${f.label}
      </button>
    `
    )
    .join('');

  filtersEl.querySelectorAll('[data-insta-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.activeInstaFilter === btn.dataset.instaFilter) return;
      state.activeInstaFilter = btn.dataset.instaFilter;
      updateTabs(filtersEl, btn);
      filterPosts();
    });
  });

  gridEl.innerHTML = SITE_CONFIG.instagramPosts
    .map(
      (post) => `
      <a class="insta-card ${post.type === 'reel' ? 'is-reel' : ''}" href="${post.url}" target="_blank" rel="noopener noreferrer">
        ${
          post.image
            ? `<div class="insta-card-media">
                <picture>
                  ${PHOTO_WIDTHS[post.image] ? `<source type="image/avif" srcset="${avifSrcset(post.image)}" sizes="auto, (max-width: 900px) 100vw, (max-width: 1120px) 50vw, 400px" />` : ''}
                  <img src="${post.image}" alt="${escapeHtml(post.title[state.lang] || post.title.ru)}" loading="lazy" decoding="async" />
                </picture>
                <span class="insta-date-pill insta-date-overlay">${post.type === 'reel' ? '▶ ' : ''}${post.date[state.lang] || post.date.ru}</span>
              </div>`
            : `<div class="insta-card-top">
                <span class="insta-tag">${post.tag[state.lang] || post.tag.ru}</span>
                <span class="insta-date-pill">${post.type === 'reel' ? '▶ ' : ''}${post.date[state.lang] || post.date.ru}</span>
              </div>`
        }
        <div class="insta-card-body">
          ${post.image ? `<span class="insta-tag">${post.tag[state.lang] || post.tag.ru}</span>` : ''}
          <span class="insta-subject">${post.subject[state.lang] || post.subject.ru}</span>
          <h3 class="insta-card-title">${post.title[state.lang] || post.title.ru}</h3>
          <p class="insta-excerpt">${post.excerpt[state.lang] || post.excerpt.ru}</p>
        </div>
        <div class="insta-card-foot">
          <span class="insta-handle-chip">${SITE_CONFIG.instagramHandle}</span>
          <span class="insta-open-link">${t.instagram.openPost}</span>
        </div>
      </a>
    `
    )
    .join('');
  filterPosts();

  function filterPosts() {
    const filter = state.activeInstaFilter;
    SITE_CONFIG.instagramPosts.forEach((post, index) => {
      gridEl.children[index].hidden = filter !== 'all' && post.category !== filter;
    });
  }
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
      const mainMoney = formatMoney(finalRsd, state.currency);
      const oldMoney = isHotelDiscounted
        ? `<span class="price-old">${formatMoney(baseRsd, state.currency)}</span>`
        : '';
      const secMoney = formatSecondaryMoney(finalRsd, state.currency);
      const extraHtml = isHotelDiscounted
        ? `<div class="price-extra">${state.lang === 'sr' ? '2. boravak −5% (1.900 RSD) · 3.+ −10% max' : state.lang === 'en' ? '2nd stay −5% (1,900 RSD) · 3rd+ −10% max' : '2-й визит −5% (1 900 RSD) · 3-й+ −10% макс.'}</div>`
        : card.extraNoteKey
          ? `<div class="price-extra">${card.extraNotePrefix} ${formatMoney(SITE_CONFIG.prices[card.extraNoteKey], state.currency)}${card.extraNoteSuffix || ''}</div>`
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
  const formData = () => ({
    ...state.quizData, lang: state.lang, contact: normalizeContact(state.replyContact),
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
            (opt) => `
            <button type="button" class="quiz-opt ${state.quizData[field] === opt.value ? 'is-selected' : ''}" data-quiz-opt="${encodeURIComponent(opt.value)}">
              <strong>${opt.label}</strong>
              <span>${opt.desc}</span>
            </button>
          `
          )
          .join('')}
      </div>
    `;

    body.querySelectorAll('[data-quiz-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.quizData[field] = decodeURIComponent(btn.dataset.quizOpt);
        state.quizStep = Math.min(totalSteps - 1, state.quizStep + 1);
        renderQuiz();
      });
    });

    nextBtn.hidden = false;
    nextBtn.textContent = t.quiz.nextBtn;
    nextBtn.onclick = () => {
      if (!state.quizData[field]) {
        state.quizData[field] = step.options[0].value;
      }
      state.quizStep = Math.min(totalSteps - 1, state.quizStep + 1);
      renderQuiz();
    };
  } else if (stepIdx === 2) {
    body.innerHTML = `
      <h3 class="quiz-question">${step.question}</h3>
      <input type="text" class="quiz-input" id="quizDogInput" maxlength="200" placeholder="${step.breedPlaceholder}" value="${escapeHtml(state.quizData.dog)}" />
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
      <textarea class="quiz-textarea" id="quizNoteInput" maxlength="1000" rows="2" placeholder="${step.notePlaceholder}">${escapeHtml(state.quizData.note)}</textarea>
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
            <a class="msg-btn msg-btn-${ch}" data-msg-channel="${ch}" href="${buildMessengerLink(ch, msgText)}" target="_blank" rel="noopener noreferrer">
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
      state.quizData = { service: '', location: '', dog: '', tasks: [], name: '', note: '' };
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
          <a class="floating-chip msg-btn-${ch}" href="${buildMessengerLink(ch, defaultMsg)}" target="_blank" rel="noopener noreferrer">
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
        <a href="${buildMessengerLink(ch, defaultMsg)}" target="_blank" rel="noopener noreferrer">${MESSENGER_SHORT[ch]}</a>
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
  renderInstagram();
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
      localStorage.setItem('terrak9_lang', lang);
      const targetPath = lang === 'ru' ? '/' : `/${lang}/`;
      if (window.location.pathname !== targetPath && window.history?.replaceState) {
        window.history.replaceState(null, '', targetPath + window.location.hash);
      }
      state.quizData.service = '';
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
      localStorage.setItem('terrak9_currency', state.currency);
      renderCurrency();
      renderServicePrice();
      renderPricing();
    });
  });

  const clubToggle = document.getElementById('clubDiscountToggle');
  if (clubToggle) {
    clubToggle.addEventListener('click', () => {
      state.clubDiscount = !state.clubDiscount;
      renderPricing();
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
