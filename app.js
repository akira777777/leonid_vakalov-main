import {
  SITE_CONFIG,
  getActiveMessengers,
  buildMessengerLink,
} from './config.js';
import { TRANSLATIONS } from './i18n.js';
import { normalizeContact, QUIZ_SERVICE_KEYS } from './booking.js';
import { animate, inView, stagger } from './motion.js';

const SERVICE_IMAGES = {
  mobile: '/assets/real/shepherd-park.jpg',
  groups: '/assets/real/plyusha-frisbee-enhanced.jpg',
};

// Only bundled photos have AVIF variants. Custom posts can use any image URL.
const PHOTO_WIDTHS = {
  '/assets/real/shepherd-park.jpg': 1000,
  '/assets/real/leonid-doberman.jpg': 1000,
  '/assets/real/leonid-tug-doberman.jpg': 1000,
  '/assets/real/plyusha-frisbee-enhanced.jpg': 1100,
  '/assets/real/fast-track-drug.jpg': 1100,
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
  lang: 'ru',
  activeService: 'mobile',
  activeInstaFilter: 'all',
  quizStep: 0,
  replyContact: '',
  submissions: new Map(),
  quizData: createQuizData(),
  openFaqIdx: 0,
};

function trackEvent(eventName, params = {}) {
  window.LVTracking?.trackEvent(eventName, { lang: state.lang, ...params });
}

function getT() {
  return TRANSLATIONS[state.lang] || TRANSLATIONS.ru;
}

function resolvePath(obj, path) {
  return path.split('.').reduce((acc, key) => (acc ? acc[key] : undefined), obj);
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
  const tabs = document.getElementById('serviceTabs');
  const selected = tabs?.querySelector(`[data-service-tab="${id}"]`);
  if (!selected) return;
  state.activeService = id;
  updateTabs(tabs, selected);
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
      const source = img.parentElement?.querySelector('source');
      if (source) source.srcset = avifSrcset(path);
      img.src = path;
    }
    img.alt = item.imageAlt;
  }

  document.getElementById('serviceMetricLabel').textContent = item.metricLabel;
  document.getElementById('serviceMetricValue').textContent = item.metricValue;
  document.getElementById('serviceTag').textContent = item.tag;
  document.getElementById('serviceTitle').textContent = item.title;
  document.getElementById('serviceDesc').textContent = item.desc;


  document.getElementById('serviceBullets').innerHTML = item.bullets
    .map((b) => `<li>${b}</li>`)
    .join('');

  const ctaBtn = document.getElementById('serviceCtaBtn');
  ctaBtn.textContent = item.cta;
  ctaBtn.onclick = () => jumpToQuizWithService(state.activeService);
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

  filters.setAttribute('aria-label', t.filterLabel);
  filters.innerHTML = t.filters.map(({ id, label }) => `
    <button class="service-tab" type="button" data-insta-filter="${id}">
      ${label} <small>${posts.filter(post => matches(post, id)).length}</small>
    </button>`).join('');
  grid.innerHTML = posts.map((post, i) => {
    const srcset = avifSrcset(post.image);
    const localVideo = Boolean(post.video);
    const badge = localVideo
      ? `${galleryPlatform(post)} · ${post.duration || t.video}`
      : post.type === 'reel'
        ? `${galleryPlatform(post)} · ${t.reel}`
        : galleryPlatform(post);
    const zoom = Number(post.zoom);
    const frameParts = [];
    if (post.frame) frameParts.push(`object-position: ${escapeHtml(post.frame)}`);
    if (zoom > 1 && zoom <= 3) {
      frameParts.push(`transform: scale(${zoom})`);
      frameParts.push(`transform-origin: ${escapeHtml(post.frame || 'center')}`);
    }
    const frame = frameParts.length ? ` style="${frameParts.join('; ')}"` : '';
    return `<button type="button" class="insta-card" data-index="${i}" aria-haspopup="dialog">
      <span class="insta-card-media">
        <picture>
          ${srcset ? `<source type="image/avif" srcset="${srcset}" sizes="auto, (max-width: 479px) 100vw, (max-width: 900px) 50vw, 390px">` : ''}
          <img src="${escapeHtml(post.image)}" alt="" width="400" height="300" loading="lazy" decoding="async"${frame}>
        </picture>
        <span class="media-type">${badge}</span>
        ${localVideo ? '<span aria-hidden="true" class="play-icon"></span>' : ''}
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
    const visibleSet = new Set(selection);
    posts.forEach((post, i) => { grid.children[i].hidden = !visibleSet.has(post); });
  }
  filters.onclick = event => {
    const btn = event.target.closest('button');
    if (btn) filter(btn.dataset.instaFilter);
  };
  filter(state.activeInstaFilter);
  grid.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    const pos = selection.indexOf(posts[Number(button.dataset.index)]);
    if (pos >= 0) openGalleryViewer(selection, pos, button);
  };
}

function bindGalleryViewer() {
  const viewer = document.getElementById('mediaViewer');
  if (!viewer) return () => {};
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
    if (post.frame) image.style.objectPosition = post.frame;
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
  if (watch) {
    watch.hidden = !watchablePosts.length;
    watch.setAttribute('aria-haspopup', 'dialog');
    const duration = watch.querySelector('small');
    if (duration) {
      duration.textContent = watchablePosts[0]?.duration || '';
      duration.hidden = !duration.textContent;
    }
    watch.onclick = () => open(watchablePosts, 0, watch);
  }
  close.onclick = () => viewer.close();
  viewer.onclick = event => { if (event.target === viewer) viewer.close(); };
  viewer.onclose = () => {
    if (viewer.open) return;
    clearStage();
    if (opener?.isConnected) opener.focus({ preventScroll: true });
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

function renderMethod() {
  const t = getT();
  document.getElementById('methodDoList').innerHTML = t.method.doList
    .map((x) => `<li>${x}</li>`)
    .join('');
  document.getElementById('methodDontList').innerHTML = t.method.dontList
    .map((x) => `<li>${x}</li>`)
    .join('');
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

  const reviews = t.coverage.reviews.filter((review) => review.text);
  const block = document.querySelector('.reviews-block');
  if (block) block.hidden = reviews.length === 0;
  document.getElementById('reviewsGrid').innerHTML = reviews
    .map(
      (r) => `
      <article class="review-card">
        <div>
          <div class="review-stars">
            <span role="img" aria-label="${escapeHtml(t.ui.fiveStars)}">★★★★★</span>
            <span class="review-lang">${escapeHtml(r.lang)}</span>
          </div>
          <p class="review-text" style="margin-top: 12px;">«${escapeHtml(r.text)}»</p>
          ${r.translation ? `<p class="review-translation">${escapeHtml(r.translation)}</p>` : ''}
        </div>
        <div class="review-author">
          <strong>${escapeHtml(r.author)}</strong>
          <span>${escapeHtml(r.dog)}</span>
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
    const { serviceKey, locationIndex, taskIndexes, dog, name, note } = state.quizData;
    return JSON.stringify([
      serviceKey, locationIndex, [...taskIndexes].sort((a, b) => a - b), dog.trim(), name.trim(), note.trim(),
      normalizeContact(state.replyContact),
    ]);
  };
  const update = () => {
    const phase = state.submissions.get(snapshot())?.phase;
    button.disabled = phase === 'sending' || phase === 'sent';
    button.textContent = phase === 'sending' ? labels.sending : labels.submit;
    status.textContent = phase && phase !== 'sending' ? labels[phase] : '';
  };
  contact.addEventListener('input', () => { state.replyContact = contact.value; });
  for (const field of body.querySelectorAll('input, textarea')) {
    field.addEventListener('input', () => {
      field.removeAttribute('aria-invalid');
      update();
    });
  }
  refreshBookingStatus = update;
  update();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    const nameInput = body.querySelector('#quizNameInput');
    const noteInput = body.querySelector('#quizNoteInput');
    const hasName = Boolean(state.quizData.name.trim());
    const hasContact = Boolean(normalizeContact(contact.value));
    if (!hasName || !hasContact) {
      status.textContent = labels.invalid;
      if (!hasName) nameInput?.setAttribute('aria-invalid', 'true');
      if (!hasContact) contact.setAttribute('aria-invalid', 'true');
      (hasName ? contact : nameInput)?.focus();
      return;
    }
    if (buildSubmissionNote().length > 1000) {
      status.textContent = labels.noteTooLong;
      noteInput?.setAttribute('aria-invalid', 'true');
      noteInput?.focus();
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
      <input type="text" class="quiz-input" id="quizDogInput" name="dog" maxlength="200" autocomplete="off" placeholder="${escapeHtml(step.breedPlaceholder)}" value="${escapeHtml(state.quizData.dog)}" />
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
      <input type="text" class="quiz-input" id="quizNameInput" name="name" form="quizSubmit" maxlength="100" autocomplete="name" placeholder="${escapeHtml(step.namePlaceholder)}" value="${escapeHtml(state.quizData.name)}" />
      <label class="quiz-field-label" for="quizNoteInput">${escapeHtml(t.quiz.noteLabel)}</label>
      <textarea class="quiz-textarea" id="quizNoteInput" name="note" form="quizSubmit" maxlength="1000" rows="2" placeholder="${escapeHtml(step.notePlaceholder)}">${escapeHtml(state.quizData.note)}</textarea>
      <div class="task-chips-label">${step.previewTitle}</div>
      <div class="msg-preview" id="quizMsgPreview">${escapeHtml(msgText)}</div>
      <form class="quiz-submit" id="quizSubmit">
        <label for="quizContact">${t.quiz.web.contact}</label>
        <input type="text" class="quiz-input" id="quizContact" name="contact" maxlength="40" autocomplete="tel" spellcheck="false" autocapitalize="off" value="${escapeHtml(state.replyContact)}" aria-describedby="quizNotice" />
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
    let copyTimer;
    copyBtn.addEventListener('click', async () => {
      trackEvent('quiz_complete', {
        channel: 'clipboard',
        service: getQuizAnswers().service || 'unspecified',
      });
      const text = buildQuizSummaryText();
      let copied = false;
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        const helper = document.createElement('textarea');
        helper.value = text;
        helper.setAttribute('readonly', '');
        helper.style.cssText = 'position:fixed;left:-9999px;top:0';
        document.body.append(helper);
        helper.select();
        try {
          copied = document.execCommand('copy');
        } catch {
          copied = false;
        }
        helper.remove();
      }
      if (copied) {
        clearTimeout(copyTimer);
        copyBtn.textContent = step.copiedBtn;
        copyTimer = setTimeout(() => {
          if (copyBtn.isConnected) copyBtn.textContent = step.copyBtn;
        }, 2000);
      }
    });

    nextBtn.hidden = false;
    nextBtn.textContent = t.quiz.resetBtn;
    nextBtn.onclick = () => {
      state.quizStep = 0;
      state.submissions.clear();
      state.replyContact = '';
      state.quizData = createQuizData();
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
        <button type="button" class="faq-trigger" aria-expanded="${idx === state.openFaqIdx}" aria-controls="faq-answer-${idx}" data-faq-idx="${idx}">
          <span>${item.q}</span>
          <span class="faq-plus" aria-hidden="true">+</span>
        </button>
        <p class="faq-answer" id="faq-answer-${idx}" ${idx === state.openFaqIdx ? '' : 'hidden'}>${item.a}</p>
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

const deferredSections = new Map(
  [
    [document.getElementById('instagram'), renderGallery],
    [document.getElementById('location'), renderCoverageAndReviews],
    [document.getElementById('faq'), renderFaq],
  ].filter(([section]) => Boolean(section))
);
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
  if (renderedSections.size === deferredSections.size) {
    sectionsObserver?.disconnect();
    sectionsObserver = null;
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
  renderStats();
  renderAbout();
  renderServices();
  renderMethod();
  renderQuiz();
  renderFooterMessengers();
  renderedSections.forEach(section => deferredSections.get(section)());
}

function bindGlobalControls() {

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
        const target = anchorTarget(a.hash);
        if (target) {
          target.tabIndex = -1;
          target.focus({ preventScroll: true });
        }
      });
    });
    const header = document.querySelector('.site-header');
    document.addEventListener('click', (event) => {
      if (drawer.hidden || !header || header.contains(event.target)) return;
      setMenuOpen(false);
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
const STAGGER_GROUPS = '.about-grid, .method-grid, .coverage-layout';

function prefersReducedMotion() {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Plays the animation (hiding targets only when fading in from 0), then removes inline styles so CSS stays in charge.
function playMotion(targets, keyframes, options) {
  const list = [...targets];
  if (!list.length) return;
  const hidesFromZero = Array.isArray(keyframes.opacity) && keyframes.opacity[0] === 0;
  const cleanup = () => list.forEach((el) => {
    el.style.opacity = '';
    el.style.transform = '';
  });
  if (hidesFromZero) list.forEach((el) => { el.style.opacity = '0'; });
  try {
    Promise.resolve(animate(list, keyframes, { ease: MOTION_EASE, ...options }).finished).then(cleanup, cleanup);
  } catch {
    cleanup();
  }
}

function initScrollReveal() {
  const els = [...document.querySelectorAll('.reveal')];
  const revealAll = () => {
    document.documentElement.classList.remove('motion');
    els.forEach((el) => el.classList.add('is-visible'));
  };
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    revealAll();
    return;
  }
  document.documentElement.classList.add('motion');
  const seen = new WeakSet();
  const stopInView = inView(els, (el) => {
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
  }, { amount: 'some', margin: '0px 0px -24px 0px' });

  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (event) => {
    if (!event.matches) return;
    stopInView?.();
    revealAll();
  });
}

function initHeroEntrance() {
  if (prefersReducedMotion()) return;
  // Keep above-the-fold H1 and LCP hero photo immediately visible (no opacity: 0 delay).
  playMotion(document.querySelectorAll('.hero-copy > *'),
    { transform: ['translateY(14px)', 'translateY(0px)'] },
    { duration: 0.6, delay: stagger(0.06) });
  const photo = document.querySelector('.hero-photo-frame');
  if (photo) {
    playMotion([photo], { transform: ['scale(1.03)', 'scale(1)'] },
      { duration: 0.85 });
  }
}

const openGalleryViewer = bindGalleryViewer();
renderAll();
bindGlobalControls();
document.documentElement.classList.add('js');
initDeferredSections();
initScrollReveal();
initHeroEntrance();
