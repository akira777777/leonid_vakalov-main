import { readFile, writeFile } from 'node:fs/promises';
import QRCode from 'qrcode';
import { PRICE_KEYS, tariffText, validatePricing, hotelDiscount } from '../pricing.js';
import { getTranslations } from '../i18n.js';

const pages = [
  { lang: 'ru', path: '/', locale: 'ru_RU' },
  { lang: 'sr', path: '/sr/', locale: 'sr_RS' },
  { lang: 'en', path: '/en/', locale: 'en_US' },
];
const alternates = [...pages, { lang: 'x-default', path: '/' }];

// Only edit known fields. Stop on missing or ambiguous markup before writing any file.
function replaceFields(source, pattern, values) {
  let index = 0;
  const result = source.replace(pattern, (_, prefix, suffix) => prefix + values[index++] + suffix);
  if (index !== values.length) {
    throw new Error('Expected ' + values.length + ' match(es) for ' + pattern + ', found ' + index);
  }
  return result;
}

function replacePriceMentions(text, keys, lang, config) {
  let index = 0;
  const updated = text.replace(/\b\d(?:[\d.,\u00a0 ]*\d)? RSD\b/g, () => {
    if (index >= keys.length) throw new Error('Unexpected price mention');
    return tariffText(keys[index++], lang, config);
  });
  if (index !== keys.length) throw new Error('Missing price mention');
  return updated;
}

function updatePage(html, page, origin, config, translations) {
  const url = origin + page.path;
  const image = origin + '/assets/real/og-cover.jpg';
  if (!html.includes('<html lang="' + page.lang + '">')) throw new Error('Expected lang=' + page.lang);
  html = replaceFields(html, /(<link rel="canonical" href=")[^"]*(")/g, [url]);
  for (const alt of alternates) {
    const pattern = new RegExp('(<link rel="alternate" hreflang="' + alt.lang + '" href=")[^"]*(")', 'g');
    html = replaceFields(html, pattern, [origin + alt.path]);
  }
  html = replaceFields(html, /(<meta property="og:locale" content=")[^"]*(")/g, [page.locale]);
  html = replaceFields(html, /(<meta property="og:locale:alternate" content=")[^"]*(")/g,
    pages.filter(p => p !== page).map(p => p.locale));
  html = replaceFields(html, /(<meta property="og:url" content=")[^"]*(")/g, [url]);
  html = replaceFields(html, /(<meta property="og:image" content=")[^"]*(")/g, [image]);
  html = replaceFields(html, /(<meta name="twitter:image" content=")[^"]*(")/g, [image]);
  let descriptionCount = 0;
  html = html.replace(/(<meta (?:name="description"|property="og:description") content=")([^"]*)(")/g,
    (_, prefix, value, suffix) => {
      descriptionCount++;
      return prefix + replacePriceMentions(value, ['singleSession', 'basePack5'], page.lang, config) + suffix;
    });
  if (descriptionCount !== 2) throw new Error('Expected two price-bearing descriptions');
  const title = translations[page.lang].pricing.clubBannerTitle.replaceAll('&', '&amp;');
  html = replaceFields(html, /(<h3 data-i18n="pricing.clubBannerTitle">)[^<]*(<\/h3>)/g, [title]);

  // Each language page points its LocalBusiness JSON-LD URL to its localized URL.
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  if (blocks.length !== 1) throw new Error('Expected one JSON-LD script');
  const json = blocks[0][1];
  const structured = JSON.parse(json);
  const business = structured['@graph'].find(item => item['@type'] === 'LocalBusiness');
  if (!business?.url || !business.image) throw new Error('Missing LocalBusiness URL or image');
  business.url = url;
  business.image = image;
  const offers = business.hasOfferCatalog?.itemListElement;
  if (offers?.length !== PRICE_KEYS.length || new Set(offers.map(offer => offer.identifier)).size !== PRICE_KEYS.length ||
      offers.some(offer => !PRICE_KEYS.includes(offer.identifier) || offer.priceCurrency !== 'RSD')) {
    throw new Error('Expected four uniquely identified RSD offers');
  }
  const prices = PRICE_KEYS.map(key => config.prices[key]);
  business.priceRange = `${Math.min(...prices)} - ${Math.max(...prices)} RSD`;
  for (const offer of offers) offer.price = String(config.prices[offer.identifier]);
  const faq = structured['@graph'].find(item => item['@type'] === 'FAQPage')?.mainEntity?.[0];
  if (!faq?.acceptedAnswer) throw new Error('Missing price FAQ');
  faq.name = replacePriceMentions(faq.name, ['basePack5'], page.lang, config);
  faq.acceptedAnswer.text = replacePriceMentions(faq.acceptedAnswer.text, ['basePackUnit'], page.lang, config);
  const updated = '\n' + JSON.stringify(structured, null, 2).split('\n').map(line => '  ' + line).join('\n') + '\n  ';
  return html.replace(json, () => updated);
}

function updateClubCard(html, origin, config) {
  html = replaceFields(html, /(<link rel="canonical" href=")[^"]*(")/g, [origin + '/club-card/']);
  const percentages = [hotelDiscount('second', config), hotelDiscount('repeat', config)];
  for (const pattern of [/<title>([^<]*)<\/title>/g, /<meta name="description" content="([^"]*)"/g,
    /<h1[^>]*id="studioTitle">([^<]*)<\/h1>/g, /<p[^>]*id="studioLead">([^<]*)<\/p>/g]) {
    let matches = 0;
    html = html.replace(pattern, (whole, copy) => {
      matches++;
      let index = 0;
      const updated = copy.replace(/\b\d+%/g, () => `${percentages[index++]}%`);
      if (index !== 2) throw new Error('Missing club discount text');
      return whole.replace(copy, () => updated);
    });
    if (matches !== 1) throw new Error('Missing club card metadata or heading');
  }
  return html;
}

function updateSitemap(xml, origin) {
  xml = replaceFields(xml, /(<loc>)[^<]*(<\/loc>)/g, pages.map(p => origin + p.path));
  for (const alt of alternates) {
    const pattern = new RegExp('(<xhtml:link rel="alternate" hreflang="' + alt.lang + '" href=")[^"]*(")', 'g');
    xml = replaceFields(xml, pattern, pages.map(() => origin + alt.path));
  }
  return xml;
}

function renderCodes(config, origin) {
  const targets = {
    site: origin,
    telegram: 'https://t.me/' + config.telegramUsername,
    group: config.telegramGroupUrl,
    instagram: config.instagramUrl,
  };
  const codes = {};
  for (const [id, url] of Object.entries(targets)) {
    if (new URL(url).protocol !== 'https:') throw new Error('Expected HTTPS for ' + id);
    const { size, data } = QRCode.create(url, { errorCorrectionLevel: 'Q' }).modules;
    const rows = Array.from({ length: size }, (_, i) => data.slice(i * size, (i + 1) * size).join(''));
    codes[id] = { url, size, rows };
  }
  return '// Generated by npm run sync from config.js\nexport const QR_MATRICES = ' +
    JSON.stringify(codes, null, 2) + ';\n';
}

export async function syncSite(root, config, write = false) {
  const { origin, protocol } = new URL(config.siteUrl);
  if (protocol !== 'https:' || ![origin, origin + '/'].includes(config.siteUrl)) {
    throw new Error('siteUrl must be an HTTPS origin without a path, query or fragment');
  }
  validatePricing(config);
  const translations = getTranslations(config);
  const transforms = new Map([
    ...pages.map(page => [page.path.slice(1) + 'index.html', html => updatePage(html, page, origin, config, translations)]),
    ['robots.txt', text => replaceFields(text, /^(Sitemap:[ \t]*)\S+([ \t]*)$/gm, [origin + '/sitemap.xml'])],
    ['sitemap.xml', xml => updateSitemap(xml, origin)],
    ['club-card/index.html', html => updateClubCard(html, origin, config)],
    ['club-card/qr-matrices.js', () => renderCodes(config, origin)],
  ]);
  const changes = [];
  for (const [file, transform] of transforms) {
    const path = new URL(file, root);
    try {
      const current = await readFile(path, 'utf8').catch(error => {
        if (error.code === 'ENOENT' && file === 'club-card/qr-matrices.js') return '';
        throw error;
      });
      let next = transform(current);
      if (file === 'club-card/qr-matrices.js' && current.includes('\r\n')) {
        next = next.replaceAll('\n', '\r\n');
      }
      if (next !== current) changes.push({ file, path, current, next });
    } catch (error) {
      throw new Error(file + ' — ' + error.message, { cause: error });
    }
  }
  if (write) {
    for (const { file, path, current, next } of changes) {
      if (current && await readFile(path, 'utf8') !== current) {
        throw new Error(file + ' changed during sync. Review the file and retry.');
      }
      await writeFile(path, next, { flag: current ? 'w' : 'wx' });
    }
  }
  return changes.map(change => change.file);
}
