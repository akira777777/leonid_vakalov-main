import { SITE_CONFIG } from './config.js';

export const PRICE_KEYS = Object.freeze(['singleSession', 'basePack5', 'groupSingle', 'hotelDay']);
export const HOTEL_TIERS = Object.freeze(['first', 'second', 'repeat']);

export function validatePricing(config = SITE_CONFIG) {
  for (const key of PRICE_KEYS) {
    if (!Number.isSafeInteger(config.prices?.[key]) || config.prices[key] <= 0) {
      throw new Error(`Invalid price: ${key}`);
    }
  }
  const { second, repeat } = config.hotelDiscounts || {};
  if (!Number.isInteger(second) || !Number.isInteger(repeat) || second < 0 || repeat < second || repeat >= 100) {
    throw new Error('Invalid hotel discount tiers');
  }
  if (!Number.isFinite(config.rsdPerEur) || config.rsdPerEur <= 0) throw new Error('Invalid RSD/EUR rate');
}

export function hotelDiscount(tier, config = SITE_CONFIG) {
  if (!HOTEL_TIERS.includes(tier)) throw new Error(`Unknown hotel tier: ${tier}`);
  return tier === 'first' ? 0 : config.hotelDiscounts[tier];
}

export function hotelRate(tier = 'first', config = SITE_CONFIG) {
  return Math.round(config.prices.hotelDay * (100 - hotelDiscount(tier, config)) / 100);
}

export function tariffAmount(key, config = SITE_CONFIG) {
  if (PRICE_KEYS.includes(key)) return config.prices[key];
  if (key === 'basePackUnit') return config.prices.basePack5 / 5;
  if (key === 'hotelSecond') return hotelRate('second', config);
  if (key === 'hotelRepeat') return hotelRate('repeat', config);
  throw new Error(`Unknown tariff: ${key}`);
}

export function tariffText(key, lang, config = SITE_CONFIG) {
  const locale = { ru: 'ru-RU', sr: 'sr-Latn-RS', en: 'en-US' }[lang] || 'ru-RU';
  return `${tariffAmount(key, config).toLocaleString(locale).replace(/\u00a0/g, ' ')} RSD`;
}

// Text templates share the same source as the calculator and static SEO sync.
export function renderTariffCopy(value, lang, config = SITE_CONFIG) {
  if (typeof value === 'string') {
    return value.replace(/\{tariff:([a-zA-Z][a-zA-Z0-9]*)\}/g, (_, key) => tariffText(key, lang, config))
      .replace(/\{discount:(second|repeat)\}/g, (_, tier) => `${hotelDiscount(tier, config)}%`);
  }
  if (Array.isArray(value)) return value.map(item => renderTariffCopy(item, lang, config));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .map(([key, item]) => [key, renderTariffCopy(item, lang, config)]));
  return value;
}
