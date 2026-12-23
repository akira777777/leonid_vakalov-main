import { SITE_CONFIG } from '/config.js';
import { renderTariffCopy, hotelDiscount } from '/pricing.js';
import { QR_MATRICES } from '/club-card/qr-matrices.js';

const QR_SHORT_LABELS = Object.fromEntries(
  Object.entries(QR_MATRICES).map(([id, { url }]) => [
    id, url.replace(/^https:\/\/(www\.)?/, '').replace(/\/$/, ''),
  ]),
);
const COMBINED_PNG_PADDING = 48;

const COPY_TEMPLATES = {
  ru: {
    backToSite: '← На сайт',
    language: 'Язык карты',
    preview: 'Предпросмотр клубной карты',
    title: 'Клубная карта мини-гостиницы (−{discount:second} / −{discount:repeat})',
    lead: 'Скидка действует на проживание в мини-гостинице. При втором визите скидка {discount:second}, с третьего визита — {discount:repeat}.',
    frontLabel: 'Лицевая сторона',
    backLabel: 'Оборотная сторона с QR-кодом',
    settingsHeading: 'Настройка карты',
    qrTargetLabel: 'Куда ведёт QR-код',
    qrTargets: {
      site: `Сайт (${QR_SHORT_LABELS.site})`,
      telegram: `Telegram @${SITE_CONFIG.telegramUsername}`,
      group: `TG-группа ${SITE_CONFIG.telegramGroupHandle}`,
      instagram: `Instagram ${SITE_CONFIG.instagramHandle}`,
    },
    ownerLabel: 'Имя владельца (необязательно)',
    ownerPlaceholder: 'Например: Александр (или пусто для тиража)',
    dogLabel: 'Кличка собаки (необязательно)',
    dogPlaceholder: 'Например: Тай или Плюша',
    cardNoLabel: 'Номер карты',
    downloadBoth: 'Скачать обе стороны',
    downloadFront: 'Лицевая · PNG',
    downloadBack: 'Оборот · PNG',
    printCard: 'Распечатать 85,6 × 54 мм',
    hint: 'При печати выберите масштаб 100%, чтобы сохранить размер карты.',
    card: {
      cityLine: 'БЕЛГРАД · НОВИ-САД · СЕРБИЯ',
      badge: 'КАРТА ГОСТЯ',
      cardId: 'НОМЕР КАРТЫ',
      discountPrefix: 'ДО',
      discountTitle: 'НА МИНИ-ГОСТИНИЦУ',
      servicesLine: 'Карта постоянного гостя',
      stamps: [
        { step: '1-Й ВИЗИТ', val: '{tariff:hotelDay}' },
        { step: '2-Й ВИЗИТ', val: '−{discount:second}' },
        { step: '3-Й+ ВИЗИТ', val: '−{discount:repeat}' },
      ],
      defaultMember: 'ПОСТОЯННЫЙ ГОСТЬ',
      memberCaption: 'ВЛАДЕЛЕЦ КАРТЫ',
      backTitle: 'Карта гостя мини-гостиницы',
      backSub: 'Накопительная скидка только на проживание:',
      perks: [
        '1-й визит — базовая ставка {tariff:hotelDay} / сутки',
        '2-й визит (повторный) — скидка {discount:second} ({tariff:hotelSecond} / сут.)',
        '3-й и последующие визиты — скидка {discount:repeat} ({tariff:hotelRepeat} / сут.)',
        'Только на проживание в гостинице (на дрессировку не действует)',
      ],
      scanCaption: 'НАВЕДИТЕ КАМЕРУ',
    },
  },
  sr: {
    backToSite: '← Nazad na sajt',
    language: 'Jezik kartice',
    preview: 'Pregled klupske kartice',
    title: 'Klubska kartica mini-pansiona (−{discount:second} / −{discount:repeat})',
    lead: 'Popust važi za boravak u mini-pansionu. Drugi boravak donosi {discount:second} popusta, a od trećeg boravka popust iznosi {discount:repeat}.',
    frontLabel: 'Prednja strana',
    backLabel: 'Poleđina sa QR kodom',
    settingsHeading: 'Podešavanje kartice',
    qrTargetLabel: 'Gde vodi QR kod',
    qrTargets: {
      site: `Sajt (${QR_SHORT_LABELS.site})`,
      telegram: `Telegram @${SITE_CONFIG.telegramUsername}`,
      group: `TG grupa ${SITE_CONFIG.telegramGroupHandle}`,
      instagram: `Instagram ${SITE_CONFIG.instagramHandle}`,
    },
    ownerLabel: 'Ime vlasnika (opciono)',
    ownerPlaceholder: 'Npr. Nikola (ili prazno za štampu)',
    dogLabel: 'Ime psa (opciono)',
    dogPlaceholder: 'Npr. Taj ili Pljuša',
    cardNoLabel: 'Broj kartice',
    downloadBoth: 'Preuzmi obe strane',
    downloadFront: 'Prednja · PNG',
    downloadBack: 'Poleđina · PNG',
    printCard: 'Štampaj 85,6 × 54 mm',
    hint: 'Pri štampanju izaberi razmeru od 100% da bi kartica zadržala dimenzije.',
    card: {
      cityLine: 'BEOGRAD · NOVI SAD · SRBIJA',
      badge: 'KARTICA GOSTA',
      cardId: 'BROJ KARTICE',
      discountPrefix: 'DO',
      discountTitle: 'ZA MINI-PANSION',
      servicesLine: 'Kartica stalnog gosta',
      stamps: [
        { step: '1. BORAVAK', val: '{tariff:hotelDay}' },
        { step: '2. BORAVAK', val: '−{discount:second}' },
        { step: '3.+ BORAVAK', val: '−{discount:repeat}' },
      ],
      defaultMember: 'STALNI GOST',
      memberCaption: 'VLASNIK KARTICE',
      backTitle: 'Kartica gosta mini-pansiona',
      backSub: 'Popust važi isključivo za boravak u pansionu:',
      perks: [
        '1. boravak — osnovna cena {tariff:hotelDay} / dan',
        '2. boravak (ponovni) — popust {discount:second} ({tariff:hotelSecond} / dan)',
        '3. i svaki sledeći boravak — popust {discount:repeat} ({tariff:hotelRepeat} / dan)',
        'Samo za boravak u pansionu (ne važi za dresuru)',
      ],
      scanCaption: 'SKENIRAJ KAMEROM',
    },
  },
  en: {
    backToSite: '← Back to site',
    language: 'Card language',
    preview: 'Club card preview',
    title: 'Mini-Hotel Club Card ({discount:second} / {discount:repeat} Off)',
    lead: 'Get {discount:second} off your second stay at the mini-hotel and {discount:repeat} off every stay from your third.',
    frontLabel: 'Front Side',
    backLabel: 'Back Side with QR Code',
    settingsHeading: 'Card Settings',
    qrTargetLabel: 'QR Destination',
    qrTargets: {
      site: `Website (${QR_SHORT_LABELS.site})`,
      telegram: `Telegram @${SITE_CONFIG.telegramUsername}`,
      group: `TG Group ${SITE_CONFIG.telegramGroupHandle}`,
      instagram: `Instagram ${SITE_CONFIG.instagramHandle}`,
    },
    ownerLabel: 'Owner Name (optional)',
    ownerPlaceholder: 'e.g. David (or blank for print batch)',
    dogLabel: 'Dog Name (optional)',
    dogPlaceholder: 'e.g. Tai or Plyusha',
    cardNoLabel: 'Card Number',
    downloadBoth: 'Download both sides',
    downloadFront: 'Front · PNG',
    downloadBack: 'Back · PNG',
    printCard: 'Print at 85.6 × 54 mm',
    hint: 'Set the print scale to 100% to keep the card at its intended size.',
    card: {
      cityLine: 'BELGRADE · NOVI SAD · SERBIA',
      badge: 'GUEST CARD',
      cardId: 'CARD ID',
      discountPrefix: 'UP TO',
      discountTitle: 'MINI-HOTEL STAY',
      servicesLine: 'Repeat Guest Loyalty Card',
      stamps: [
        { step: '1ST STAY', val: '{tariff:hotelDay}' },
        { step: '2ND STAY', val: '−{discount:second}' },
        { step: '3RD+ STAY', val: '−{discount:repeat}' },
      ],
      defaultMember: 'RETURNING GUEST',
      memberCaption: 'CARDHOLDER',
      backTitle: 'Mini-Hotel Loyalty Card',
      backSub: 'Repeat-stay discount for mini-hotel boarding only:',
      perks: [
        '1st stay — standard rate {tariff:hotelDay} / day',
        '2nd stay — {discount:second} off ({tariff:hotelSecond} / day)',
        '3rd stay & beyond — {discount:repeat} off ({tariff:hotelRepeat} / day)',
        'Mini-hotel boarding only (does not apply to training)',
      ],
      scanCaption: 'SCAN WITH CAMERA',
    },
  },
};

const COPY = Object.fromEntries(Object.entries(COPY_TEMPLATES).map(([lang, copy]) => [lang, renderTariffCopy(copy, lang)]));

const urlLang = new URLSearchParams(location.search).get('lang');
const state = {
  lang: Object.hasOwn(COPY, urlLang) ? urlLang : (() => { try { return localStorage.getItem('terrak9_lang'); } catch { return null; } })() || 'ru',
  qrTarget: 'site',
  owner: '',
  dog: '',
  cardNo: 'LV-001',
};

if (!Object.hasOwn(COPY, state.lang)) state.lang = 'ru';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawFront(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const c = COPY[state.lang].card;

  ctx.clearRect(0, 0, W, H);

  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#132019');
  bg.addColorStop(0.55, '#1A2D23');
  bg.addColorStop(1, '#121E17');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow = ctx.createRadialGradient(W * 0.84, H * 0.18, 20, W * 0.84, H * 0.18, 420);
  glow.addColorStop(0, 'rgba(184, 88, 53, 0.28)');
  glow.addColorStop(1, 'rgba(184, 88, 53, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.strokeStyle = 'rgba(246, 243, 236, 0.065)';
  ctx.lineWidth = 2;
  const curves = [
    [-40, 520, 220, 440, 480, 550, 1060, 390],
    [-40, 440, 260, 350, 540, 460, 1060, 280],
    [-40, 340, 290, 240, 620, 340, 1060, 160],
    [160, 660, 480, 510, 760, 560, 1060, 470],
  ];
  curves.forEach(([x0, y0, c1x, c1y, c2x, c2y, x1, y1]) => {
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, x1, y1);
    ctx.stroke();
  });
  ctx.restore();

  ctx.strokeStyle = 'rgba(217, 152, 118, 0.34)';
  ctx.lineWidth = 2;
  roundRect(ctx, 28, 28, W - 56, H - 56, 20);
  ctx.stroke();

  // Top-left monogram emblem
  const mx = 68;
  const my = 62;
  ctx.strokeStyle = '#E8C4AD';
  ctx.lineWidth = 2.6;
  roundRect(ctx, mx, my, 54, 54, 13);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(mx + 14, my + 15);
  ctx.lineTo(mx + 14, my + 39);
  ctx.lineTo(mx + 26, my + 39);
  ctx.moveTo(mx + 29, my + 15);
  ctx.lineTo(mx + 36, my + 39);
  ctx.lineTo(mx + 43, my + 15);
  ctx.strokeStyle = '#F6F3EC';
  ctx.lineWidth = 2.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(mx + 24.5, my + 17, 3.5, 0, Math.PI * 2);
  ctx.fillStyle = '#D98562';
  ctx.fill();

  ctx.fillStyle = '#F6F3EC';
  ctx.font = '700 28px "Manrope", sans-serif';
  ctx.fillText(SITE_CONFIG.brandName, 140, 88);

  ctx.fillStyle = 'rgba(246, 243, 236, 0.62)';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText(c.cityLine, 140, 114);

  // Top-right HOTEL CARD badge
  ctx.fillStyle = 'rgba(184, 88, 53, 0.24)';
  ctx.strokeStyle = 'rgba(217, 133, 98, 0.65)';
  ctx.lineWidth = 1.8;
  roundRect(ctx, W - 252, 64, 184, 44, 22);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#F4C3AB';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(c.badge, W - 160, 92);
  ctx.textAlign = 'left';

  // Centerpiece: −5% / −10% + Mini-Hotel title
  ctx.fillStyle = '#E8B294';
  ctx.font = '500 16px "JetBrains Mono", monospace';
  ctx.fillText(c.discountPrefix, 70, 212);

  const foil = ctx.createLinearGradient(68, 210, 420, 360);
  foil.addColorStop(0, '#F7DFC9');
  foil.addColorStop(0.5, '#E4A480');
  foil.addColorStop(1, '#C56B45');
  ctx.fillStyle = foil;
  ctx.font = '700 132px "Manrope", sans-serif';
  ctx.fillText(`−${hotelDiscount('repeat')}%`, 64, 336, 350);

  // Vertical hairline divider
  ctx.strokeStyle = 'rgba(246, 243, 236, 0.22)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(430, 200);
  ctx.lineTo(430, 344);
  ctx.stroke();

  // Right text next to -10%
  ctx.fillStyle = '#F6F3EC';
  ctx.font = '700 32px "Manrope", sans-serif';
  ctx.fillText(c.discountTitle, 464, 250);

  ctx.fillStyle = 'rgba(246, 243, 236, 0.78)';
  ctx.font = '500 22px "Manrope", sans-serif';
  ctx.fillText(c.servicesLine, 464, 290);

  // 3-step loyalty tier pills (1st -> 2nd -5% -> 3rd+ -10% MAX)
  const pillW = 148;
  const pillH = 66;
  const pillY = 374;
  c.stamps.forEach((st, idx) => {
    const px = 68 + idx * (pillW + 18);
    const isMax = idx === 2;
    ctx.fillStyle = isMax ? 'rgba(184, 88, 53, 0.32)' : 'rgba(246, 243, 236, 0.06)';
    ctx.strokeStyle = isMax ? 'rgba(217, 133, 98, 0.85)' : 'rgba(246, 243, 236, 0.2)';
    ctx.lineWidth = 1.6;
    roundRect(ctx, px, pillY, pillW, pillH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(246, 243, 236, 0.62)';
    ctx.font = '500 12px "JetBrains Mono", monospace';
    ctx.fillText(st.step, px + 14, pillY + 24);

    ctx.fillStyle = isMax ? '#F6D5C2' : '#F6F3EC';
    ctx.font = '700 20px "JetBrains Mono", monospace';
    ctx.fillText(st.val, px + 14, pillY + 51);
  });

  // Bottom bar divider
  ctx.strokeStyle = 'rgba(246, 243, 236, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(68, 486);
  ctx.lineTo(W - 68, 486);
  ctx.stroke();

  // Bottom left: Member name & dog
  ctx.fillStyle = 'rgba(246, 243, 236, 0.5)';
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillText(c.memberCaption, 68, 520);

  const memberParts = [state.owner.trim(), state.dog.trim()].filter(Boolean);
  const memberLine = memberParts.length ? memberParts.join(' & ').toUpperCase() : c.defaultMember;
  ctx.fillStyle = '#F6F3EC';
  ctx.font = '600 25px "Manrope", sans-serif';
  ctx.fillText(memberLine.slice(0, 34), 68, 558, 600);

  // Bottom right: Card number
  const cardNoText = (state.cardNo.trim() || 'LV-001').toUpperCase();
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(246, 243, 236, 0.5)';
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillText(c.cardId, W - 68, 520);

  ctx.fillStyle = '#F0B092';
  ctx.font = '500 26px "JetBrains Mono", monospace';
  ctx.fillText(`№ ${cardNoText}`, W - 68, 558, 250);
  ctx.textAlign = 'left';
}

function drawBack(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  const c = COPY[state.lang].card;
  const qrData = QR_MATRICES[state.qrTarget] || QR_MATRICES.site;

  ctx.clearRect(0, 0, W, H);

  ctx.fillStyle = '#F6F3EC';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#17251D';
  ctx.fillRect(0, 0, W, 16);

  ctx.strokeStyle = 'rgba(23, 37, 29, 0.14)';
  ctx.lineWidth = 2;
  roundRect(ctx, 28, 38, W - 56, H - 66, 20);
  ctx.stroke();

  // Left Column
  ctx.fillStyle = '#B85835';
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText(`${SITE_CONFIG.brandName} · ${c.badge}`, 64, 88);

  ctx.fillStyle = '#17251D';
  ctx.font = '600 42px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(c.backTitle, 64, 142, 551);

  ctx.fillStyle = '#5A6960';
  ctx.font = '500 18px "Manrope", sans-serif';
  ctx.fillText(c.backSub, 64, 178, 551);

  let py = 228;
  c.perks.forEach((line, idx) => {
    ctx.fillStyle = idx === 2 ? '#B85835' : '#2D4A3A';
    ctx.beginPath();
    ctx.arc(72, py - 6, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = idx === 3 ? '#5A6960' : '#17251D';
    ctx.font = idx === 2 ? '700 19px "Manrope", sans-serif' : '600 18px "Manrope", sans-serif';
    ctx.fillText(line, 92, py, 523);
    py += 44;
  });

  ctx.strokeStyle = 'rgba(23, 37, 29, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(64, 424);
  ctx.lineTo(615, 424);
  ctx.stroke();

  ctx.fillStyle = '#17251D';
  ctx.font = '700 23px "JetBrains Mono", monospace';
  ctx.fillText(SITE_CONFIG.phoneDisplay, 64, 466);

  ctx.fillStyle = '#5A6960';
  ctx.font = '500 16px "Manrope", sans-serif';
  ctx.fillText('Viber · WhatsApp · Telegram', 64, 494);

  ctx.fillStyle = '#17251D';
  ctx.font = '500 17px "JetBrains Mono", monospace';
  ctx.fillText(`TG: @${SITE_CONFIG.telegramUsername}  ·  ${SITE_CONFIG.telegramGroupHandle}`, 64, 534);
  ctx.fillText(`IG: ${SITE_CONFIG.instagramHandle}  ·  ${QR_SHORT_LABELS.site}`, 64, 566, 880);

  // Right Column: Scannable QR card
  const boxX = 650;
  const boxY = 82;
  const boxW = 296;
  const boxH = 382;

  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = 'rgba(23, 37, 29, 0.14)';
  ctx.lineWidth = 2;
  roundRect(ctx, boxX, boxY, boxW, boxH, 20);
  ctx.fill();
  ctx.stroke();

  const quiet = 26;
  const qrArea = boxW - quiet * 2;
  const cell = Math.floor(qrArea / qrData.size);
  const actualSize = cell * qrData.size;
  const startX = boxX + Math.floor((boxW - actualSize) / 2);
  const startY = boxY + 28;

  ctx.fillStyle = '#15221B';
  for (let r = 0; r < qrData.size; r++) {
    const row = qrData.rows[r];
    for (let col = 0; col < qrData.size; col++) {
      if (row[col] === '1') {
        ctx.fillRect(startX + col * cell, startY + r * cell, cell, cell);
      }
    }
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#B85835';
  ctx.font = '500 13px "JetBrains Mono", monospace';
  ctx.fillText(c.scanCaption, boxX + boxW / 2, startY + actualSize + 36);

  ctx.fillStyle = '#17251D';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText(QR_SHORT_LABELS[state.qrTarget], boxX + boxW / 2, startY + actualSize + 62, boxW - 20);

  const cardNoText = (state.cardNo.trim() || 'LV-001').toUpperCase();
  ctx.textAlign = 'right';
  ctx.fillStyle = '#5A6960';
  ctx.font = '500 18px "JetBrains Mono", monospace';
  ctx.fillText(`№ ${cardNoText}`, W - 64, 566, 250);
  ctx.textAlign = 'left';
}

function renderUI() {
  const t = COPY[state.lang];
  document.documentElement.lang = state.lang;
  document.title = `${t.title} · ${SITE_CONFIG.brandName}`;
  document.querySelector('meta[name="description"]').content = t.lead;
  const homePath = state.lang === 'ru' ? '/' : `/${state.lang}/`;
  const backToSite = document.getElementById('backToSiteBtn');
  backToSite.textContent = t.backToSite;
  backToSite.href = homePath;
  document.getElementById('cardBrandLink').href = homePath;
  document.getElementById('cardLanguages').setAttribute('aria-label', t.language);
  document.getElementById('cardPreview').setAttribute('aria-label', t.preview);
  document.getElementById('studioTitle').textContent = t.title;
  document.getElementById('studioLead').textContent = t.lead;
  document.getElementById('frontLabel').textContent = t.frontLabel;
  document.getElementById('backLabel').textContent = t.backLabel;
  document.getElementById('settingsHeading').textContent = t.settingsHeading;
  document.getElementById('qrTargetLabel').textContent = t.qrTargetLabel;
  document.getElementById('ownerLabel').textContent = t.ownerLabel;
  document.getElementById('ownerInput').placeholder = t.ownerPlaceholder;
  document.getElementById('dogLabel').textContent = t.dogLabel;
  document.getElementById('dogInput').placeholder = t.dogPlaceholder;
  document.getElementById('cardNoLabel').textContent = t.cardNoLabel;
  document.getElementById('downloadBothLabel').textContent = t.downloadBoth;
  document.getElementById('downloadFrontBtn').textContent = t.downloadFront;
  document.getElementById('downloadBackBtn').textContent = t.downloadBack;
  document.getElementById('printCardBtn').textContent = t.printCard;
  document.getElementById('studioHint').textContent = t.hint;

  document.querySelectorAll('[data-card-lang]').forEach((btn) => {
    const active = btn.dataset.cardLang === state.lang;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  document.querySelectorAll('[data-qr]').forEach((btn) => {
    btn.textContent = t.qrTargets[btn.dataset.qr];
  });
  drawFront(document.getElementById('frontCanvas'));
  renderQr();
}

function renderQr() {
  document.getElementById('activeQrUrlBadge').textContent = QR_SHORT_LABELS[state.qrTarget];
  document.querySelectorAll('[data-qr]').forEach((btn) => {
    const active = btn.dataset.qr === state.qrTarget;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  drawBack(document.getElementById('backCanvas'));
}

function downloadCanvas(canvas, filename) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const link = document.createElement('a');
    link.download = filename;
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }, 'image/png');
}

function combinedPngSize(front, back) {
  return {
    width: Math.max(front.width, back.width) + COMBINED_PNG_PADDING * 2,
    height: front.height + back.height + COMBINED_PNG_PADDING * 3,
  };
}

function downloadCombined() {
  const front = document.getElementById('frontCanvas');
  const back = document.getElementById('backCanvas');
  const pad = COMBINED_PNG_PADDING;
  const size = combinedPngSize(front, back);
  const combined = document.createElement('canvas');
  combined.width = size.width;
  combined.height = size.height;
  const ctx = combined.getContext('2d');
  ctx.fillStyle = '#EDE7DA';
  ctx.fillRect(0, 0, combined.width, combined.height);
  ctx.drawImage(front, pad, pad);
  ctx.drawImage(back, pad, front.height + pad * 2);
  const slug = (state.cardNo.trim() || 'LV-001').replace(/[^a-zA-Z0-9_-]/g, '');
  downloadCanvas(combined, `leonid-vakalov-hotel-card-${slug}-${state.lang}.png`);
}

function bindEvents() {
  document.querySelectorAll('[data-card-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.lang === btn.dataset.cardLang) return;
      state.lang = btn.dataset.cardLang;
      const url = new URL(location.href);
      url.searchParams.set('lang', state.lang);
      history.replaceState(null, '', url);
      renderUI();
    });
  });

  document.querySelectorAll('[data-qr]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.qrTarget === btn.dataset.qr) return;
      state.qrTarget = btn.dataset.qr;
      renderQr();
    });
  });

  document.getElementById('ownerInput').addEventListener('input', (e) => {
    state.owner = e.target.value;
    drawFront(document.getElementById('frontCanvas'));
  });

  document.getElementById('dogInput').addEventListener('input', (e) => {
    state.dog = e.target.value;
    drawFront(document.getElementById('frontCanvas'));
  });

  document.getElementById('cardNoInput').addEventListener('input', (e) => {
    state.cardNo = e.target.value;
    drawFront(document.getElementById('frontCanvas'));
    drawBack(document.getElementById('backCanvas'));
  });

  document.getElementById('downloadFrontBtn').addEventListener('click', () => {
    const slug = (state.cardNo.trim() || 'LV-001').replace(/[^a-zA-Z0-9_-]/g, '');
    downloadCanvas(document.getElementById('frontCanvas'), `leonid-vakalov-hotel-card-front-${slug}.png`);
  });

  document.getElementById('downloadBackBtn').addEventListener('click', () => {
    const slug = (state.cardNo.trim() || 'LV-001').replace(/[^a-zA-Z0-9_-]/g, '');
    downloadCanvas(document.getElementById('backCanvas'), `leonid-vakalov-hotel-card-back-qr-${slug}.png`);
  });

  document.getElementById('downloadBothBtn').addEventListener('click', downloadCombined);
  document.getElementById('printCardBtn').addEventListener('click', () => window.print());
}

// Canvas text does not repaint automatically when a new language loads more glyphs.
document.fonts?.addEventListener('loadingdone', () => {
  drawFront(document.getElementById('frontCanvas'));
  drawBack(document.getElementById('backCanvas'));
});
bindEvents();
renderUI();
const front = document.getElementById('frontCanvas');
const back = document.getElementById('backCanvas');
const combinedSize = combinedPngSize(front, back);
document.getElementById('frontPngSize').textContent = `${front.width} × ${front.height} px`;
document.getElementById('combinedPngSize').textContent = `PNG · ${combinedSize.width} × ${combinedSize.height} px`;
document.getElementById('cardLanguages').hidden = false;
document.querySelector('.studio-layout').hidden = false;
