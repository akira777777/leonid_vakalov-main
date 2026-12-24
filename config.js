/**
 * Леонид Вакалов — Единый файл настроек сайта.
 * Актуальные контакты из Telegram (@Leonic66) и Instagram (@vakalovleonid).
 * Как только укажете сербский номер в phoneRaw (например, '381601234567'),
 * кнопки Viber и WhatsApp включатся автоматически.
 */
export const SITE_CONFIG = {
  brandName: 'LEONID VAKALOV',
  brandShort: 'LV · K9',
  siteUrl: 'https://leonidvakalov.site',

  // Аналитика (вставьте ID, чтобы автоматически включить трекинг Lead / Contact для Meta Ads и GA4)
  analytics: {
    metaPixelId: '',      // например: '123456789012345'
    ga4MeasurementId: '', // например: 'G-XXXXXXXXXX'
  },

  // Реальные контакты
  telegramUsername: 'Leonic66',
  telegramGroupHandle: '@montedog',
  telegramGroupUrl: 'https://t.me/montedog',
  instagramHandle: '@vakalovleonid',
  instagramUrl: 'https://www.instagram.com/vakalovleonid/',
  facebookGroupUrl: 'https://www.facebook.com/groups/1815558478721666/',
  googleMapsUrl: '', // Вставьте ссылку на реальную карточку Google Business Profile

  // Сербский номер телефона — автоматически включает Viber и WhatsApp на RU / SR / EN
  phoneDisplay: '+381 62 197 6540',
  phoneRaw: '381621976540',


  // Фото, локальные MP4 и Reels с указанием источника.
  gallery: [
    {
      category: 'sport',
      image: '/assets/practice/pitch-1.avif',
      video: '/assets/practice/pitch-1.mp4', duration: '0:32',
      url: 'https://t.me/montedog/12',
      title: { ru: 'Старт по сигналу' },
    },
    {
      id: 'DeoR5bniHsL',
      type: 'p',
      category: 'sport',
      image: '/assets/real/plyusha-frisbee-enhanced.jpg',
      date: { ru: 'Пост · Окт 2026' },
      url: 'https://www.instagram.com/vakalovleonid/p/DeoR5bniHsL/',
      tag: { ru: 'Дог-фризби · Открытый парк' },
      subject: { ru: 'Плюша · Фризби' },
      title: {
        ru: 'С Плюшей на тренировке по фризби: техника высыла и броска',
      },
      excerpt: {
        ru: '«Какое же удовольствие быть просто спортсменом. Мы с Плюшей на тренировке по фризби — меняем технику высыла и броска».',
      },
    },
    {
      category: 'method',
      image: '/assets/practice/tai.avif',
      id: 'DeOi3L9iC34', type: 'reel',
      url: 'https://www.instagram.com/vakalovleonid/reel/DeOi3L9iC34/',
      title: { ru: 'Знакомьтесь, овчарка Тай' },
    },
    {
      category: 'method',
      image: '/assets/practice/team.avif',
      url: 'https://www.instagram.com/vakalovleonid/p/Cx5xg1QqgOx/',
      title: { ru: 'Мой путь в кинологию' },
    },
    {
      id: 'Df4KRrLiDN1',
      type: 'p',
      category: 'method',
      image: '/assets/real/shepherd-park.jpg',
      date: { ru: 'Пост · Ноя 2026' },
      url: 'https://www.instagram.com/vakalovleonid/p/Df4KRrLiDN1/',
      tag: { ru: 'Порода и контакт' },
      subject: { ru: 'Немецкая овчарка · Парк' },
      title: {
        ru: 'Человекоориентированность пород и ответственное владение',
      },
      excerpt: {
        ru: 'Размышления о том, как столетия селекции формируют контакт собаки с человеком и почему осознанный выбор породы решает половину задач.',
      },
    },
    {
      category: 'sport',
      image: '/assets/practice/pitch-2.avif',
      video: '/assets/practice/pitch-2.mp4', duration: '0:40',
      url: 'https://t.me/montedog/12',
      title: { ru: 'Работа на дистанции' },
    },
    {
      category: 'sport',
      image: '/assets/practice/group-8.avif',
      url: 'https://t.me/montedog/8',
      title: { ru: 'Группа в парке' },
    },
    {
      id: 'DgZ1l-Rift7',
      type: 'reel',
      category: 'sport',
      image: '/assets/practice/lyutsik.avif',
      date: { ru: 'Reel · Дек 2026' },
      url: 'https://www.instagram.com/vakalovleonid/reel/DgZ1l-Rift7/',
      tag: { ru: 'BH & Мини-аджилити' },
      subject: { ru: 'Чихуахуа Люцик · 5 лет' },
      title: {
        ru: 'Чихуахуа Люцик (5 лет): старт в BH и мини-аджилити',
      },
      excerpt: {
        ru: '«В минусах — возраст и отсутствие игровой мотивации. В плюсах — желание работать и пищевая мотивация. Посмотрим, что получится».',
      },
    },
    {
      category: 'sport',
      image: '/assets/practice/group-9.avif',
      url: 'https://t.me/montedog/9',
      title: { ru: 'Занятие в Подгорице' },
    },
    {
      id: 'Cxt-ZP0qEN6',
      type: 'p',
      category: 'method',
      image: '/assets/real/leonid-tug-doberman.jpg',
      date: { ru: 'Закреплено · 181 лайк' },
      url: 'https://www.instagram.com/vakalovleonid/p/Cxt-ZP0qEN6/',
      tag: { ru: 'Инструктор · О профессии' },
      subject: { ru: 'О профессии и драйве' },
      title: {
        ru: '«Это странное слово КИНОЛОГ»: инструктор по дрессировке и спорту',
      },
      excerpt: {
        ru: 'Почему практическая дрессировка и спорт с собаками — это живое ремесло, опирающееся на понимание поведения, мотивации и породных особенностей.',
      },
    },
    {
      category: 'method',
      image: '/assets/practice/plyusha.avif',
      id: 'DefDDZACRwX', type: 'reel',
      url: 'https://www.instagram.com/vakalovleonid/reel/DefDDZACRwX/',
      title: { ru: 'Плюша и автомобиль' },
    },
    {
      category: 'method',
      image: '/assets/practice/coast.avif',
      url: 'https://www.instagram.com/vakalovleonid/p/DeeI83siXUH/',
      title: { ru: 'Как я выбираю задачи' },
    },
    {
      id: 'DeOn8Ujiwsz',
      type: 'reel',
      category: 'sport',
      image: '/assets/practice/tai-training.avif',
      date: { ru: 'Reel · Окт 2026' },
      url: 'https://www.instagram.com/vakalovleonid/reel/DeOn8Ujiwsz/',
      tag: { ru: 'Комплексная работа · ВНД' },
      subject: { ru: 'ВЕО Тай · Сильный ВНД' },
      title: {
        ru: 'ВЕО Тай: комплексная работа (сильный тип ВНД)',
      },
      excerpt: {
        ru: 'Живая работа с кобелём восточно-европейской овчарки: контакт, выдержка и управление собакой с сильным типом нервной системы.',
      },
    },
    {
      category: 'method',
      image: '/assets/practice/archive.avif',
      url: 'https://www.instagram.com/vakalovleonid/p/Cx5xg1QqgOx/',
      title: { ru: 'Из архива инструктора' },
    },
    {
      category: 'sport',
      image: '/assets/practice/pitch-3.avif',
      video: '/assets/practice/pitch-3.mp4', duration: '0:23',
      url: 'https://t.me/montedog/12',
      title: { ru: 'Пробежка между конусами' },
    },
    {
      id: 'Cx8dYmdK2x2',
      type: 'p',
      category: 'method',
      image: '/assets/real/fast-track-drug.jpg',
      date: { ru: 'Закреплено · Журнал «ДРУГ»' },
      url: 'https://www.instagram.com/vakalovleonid/p/Cx8dYmdK2x2/',
      tag: { ru: 'Авторский спорт' },
      subject: { ru: 'Дисциплина «Фаст-трек»' },
      title: {
        ru: '«Фаст — значит быстрый»: как создавалась дисциплина Фаст-трек',
      },
      excerpt: {
        ru: 'Доступная спортивная альтернатива профессиональному аджилити, объединившая полосу препятствий, зону выдержки и прикладное послушание.',
      },
    },
  ],
};

export function getActiveMessengers(lang = 'ru') {
  const hasPhone = Boolean(SITE_CONFIG.phoneRaw && SITE_CONFIG.phoneRaw.trim().length > 5);
  if (!hasPhone) {
    return ['telegram', 'instagram'];
  }
  const byLang = {
    ru: ['telegram', 'whatsapp', 'viber'],
  };
  return byLang[lang] || byLang.ru;
}

const NUMBER_LOCALES = {
  ru: 'ru-RU',
};

function formatNumber(amount, lang = 'ru') {
  return amount.toLocaleString(NUMBER_LOCALES[lang] || NUMBER_LOCALES.ru);
}

export function buildMessengerLink(channel, text) {
  const encoded = encodeURIComponent(text);
  if (channel === 'telegram') {
    return `https://t.me/${SITE_CONFIG.telegramUsername}?text=${encoded}`;
  }
  if (channel === 'instagram') {
    return SITE_CONFIG.instagramUrl;
  }
  if (channel === 'whatsapp' && SITE_CONFIG.phoneRaw) {
    return `https://wa.me/${SITE_CONFIG.phoneRaw}?text=${encoded}`;
  }
  if (channel === 'viber' && SITE_CONFIG.phoneRaw) {
    return `viber://chat?number=%2B${SITE_CONFIG.phoneRaw}&text=${encoded}`;
  }
  return `https://t.me/${SITE_CONFIG.telegramUsername}?text=${encoded}`;
}
