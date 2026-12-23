/**
 * Леонид Вакалов — Единый файл настроек сайта.
 * Актуальные контакты из Telegram (@Leonic66) и Instagram (@vakalovleonid).
 * Как только укажете сербский номер в phoneRaw (например, '381601234567'),
 * кнопки Viber и WhatsApp включатся автоматически.
 */
export const SITE_CONFIG = {
  brandName: 'LEONID VAKALOV',
  brandShort: 'LV · K9',
  siteUrl: 'https://leonidvakalov.cloud',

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

  // Валюта и базовые тарифы
  rsdPerEur: 117,

  prices: {
    singleSession: 3000,   // Индивидуальное занятие с выездом
    basePack5: 15000,      // Базовый пакет: 5 занятий (5 × 3 000 RSD)
    groupSingle: 1000,     // Группа спортивного совершенствования / занятие (коррекция от числа участников)
    hotelDay: 2000,        // Мини-гостиница / сутки
  },
  // Repeat-guest discounts apply only to boarding, not training.
  hotelDiscounts: { second: 5, repeat: 10 },

  // Фото, локальные MP4 и Reels с указанием источника.
  gallery: [
    {
      category: 'sport',
      image: '/assets/practice/pitch-1.avif',
      video: '/assets/practice/pitch-1.mp4', duration: '0:32',
      url: 'https://t.me/montedog/12',
      title: { ru: 'Старт по сигналу', sr: 'Start na znak', en: 'Starting on cue' },
    },
    {
      id: 'DeoR5bniHsL',
      type: 'p',
      category: 'sport',
      image: '/assets/real/plyusha-frisbee-enhanced.jpg',
      date: { ru: 'Пост · Окт 2026', sr: 'Objava · Okt 2026', en: 'Post · Oct 2026' },
      url: 'https://www.instagram.com/vakalovleonid/p/DeoR5bniHsL/',
      tag: { ru: 'Дог-фризби · Открытый парк', sr: 'Dog frizbi · Otvoreni park', en: 'Disc Dog · Open Park' },
      subject: { ru: 'Плюша · Фризби', sr: 'Pljuša · Frizbi', en: 'Plyusha · Frisbee' },
      title: {
        ru: 'С Плюшей на тренировке по фризби: техника высыла и броска',
        sr: 'Sa Pljušom na treningu frizbija: tehnika slanja i bacanja',
        en: 'Frisbee session with Plyusha: refining send-outs & throws',
      },
      excerpt: {
        ru: '«Какое же удовольствие быть просто спортсменом. Мы с Плюшей на тренировке по фризби — меняем технику высыла и броска».',
        sr: '„Kakvo je zadovoljstvo biti prosto sportista. Sa Pljušom na treningu frizbija — menjamo tehniku slanja i bacanja.“',
        en: '“What a joy to simply be an athlete. Out in the park with Plyusha refining our send-out and disc-throw mechanics.”',
      },
    },
    {
      category: 'method',
      image: '/assets/practice/tai.avif',
      id: 'DeOi3L9iC34', type: 'reel',
      url: 'https://www.instagram.com/vakalovleonid/reel/DeOi3L9iC34/',
      title: { ru: 'Знакомьтесь, овчарка Тай', sr: 'Upoznajte ovčara Taja', en: 'Meet Tai, the shepherd' },
    },
    {
      category: 'method',
      image: '/assets/practice/team.avif',
      url: 'https://www.instagram.com/vakalovleonid/p/Cx5xg1QqgOx/',
      title: { ru: 'Мой путь в кинологию', sr: 'Moj put u kinologiju', en: 'My path to dog training' },
    },
    {
      id: 'Df4KRrLiDN1',
      type: 'p',
      category: 'method',
      image: '/assets/real/shepherd-park.jpg',
      date: { ru: 'Пост · Ноя 2026', sr: 'Objava · Nov 2026', en: 'Post · Nov 2026' },
      url: 'https://www.instagram.com/vakalovleonid/p/Df4KRrLiDN1/',
      tag: { ru: 'Порода и контакт', sr: 'Rasa i kontakt', en: 'Breed & Bond' },
      subject: { ru: 'Немецкая овчарка · Парк', sr: 'Nemački ovčar · Park', en: 'German Shepherd · Park' },
      title: {
        ru: 'Человекоориентированность пород и ответственное владение',
        sr: 'Usmerenost rase na čoveka i odgovorno vlasništvo',
        en: 'Human-oriented breeding & responsible dog ownership',
      },
      excerpt: {
        ru: 'Размышления о том, как столетия селекции формируют контакт собаки с человеком и почему осознанный выбор породы решает половину задач.',
        sr: 'O tome kako generacije selekcije grade povezanost psa sa čovekom i zašto svestan izbor rase rešava pola posla.',
        en: 'Reflections on how generations of purposeful breeding shape engagement and why responsible ownership starts with understanding.',
      },
    },
    {
      category: 'sport',
      image: '/assets/practice/pitch-2.avif',
      video: '/assets/practice/pitch-2.mp4', duration: '0:40',
      url: 'https://t.me/montedog/12',
      title: { ru: 'Работа на дистанции', sr: 'Rad na daljinu', en: 'Working at a distance' },
    },
    {
      category: 'sport',
      image: '/assets/practice/group-8.avif',
      url: 'https://t.me/montedog/8',
      title: { ru: 'Группа в парке', sr: 'Grupa u parku', en: 'Training group in the park' },
    },
    {
      id: 'DgZ1l-Rift7',
      type: 'reel',
      category: 'sport',
      image: '/assets/practice/lyutsik.avif',
      date: { ru: 'Reel · Дек 2026', sr: 'Reel · Dec 2026', en: 'Reel · Dec 2026' },
      url: 'https://www.instagram.com/vakalovleonid/reel/DgZ1l-Rift7/',
      tag: { ru: 'BH & Мини-аджилити', sr: 'BH & Mini-agiliti', en: 'BH & Mini-Agility' },
      subject: { ru: 'Чихуахуа Люцик · 5 лет', sr: 'Čivava Ljucik · 5 god.', en: 'Chihuahua Lyutsik · 5 yrs' },
      title: {
        ru: 'Чихуахуа Люцик (5 лет): старт в BH и мини-аджилити',
        sr: 'Čivava Ljucik (5 god.): početak BH i mini-agilitija',
        en: '5-year-old Chihuahua Lyutsik starting BH & mini-agility',
      },
      excerpt: {
        ru: '«В минусах — возраст и отсутствие игровой мотивации. В плюсах — желание работать и пищевая мотивация. Посмотрим, что получится».',
        sr: '„U minusu su godine i nedostatak igračke motivacije. U plusu — želja za radom i motivacija hranom. Videćemo rezultat.“',
        en: '“Challenges: age and low toy drive. Strengths: eagerness to work and solid food motivation. Size never blocks real sport.”',
      },
    },
    {
      category: 'sport',
      image: '/assets/practice/group-9.avif',
      url: 'https://t.me/montedog/9',
      title: { ru: 'Занятие в Подгорице', sr: 'Trening u Podgorici', en: 'A session in Podgorica' },
    },
    {
      id: 'Cxt-ZP0qEN6',
      type: 'p',
      category: 'method',
      image: '/assets/real/leonid-tug-doberman.jpg',
      date: { ru: 'Закреплено · 181 лайк', sr: 'Zakačeno · 181 lajk', en: 'Pinned · 181 likes' },
      url: 'https://www.instagram.com/vakalovleonid/p/Cxt-ZP0qEN6/',
      tag: { ru: 'Инструктор · О профессии', sr: 'Instruktor · O profesiji', en: 'Instructor · On the Craft' },
      subject: { ru: 'О профессии и драйве', sr: 'O profesiji i motivaciji', en: 'Craft & Drive' },
      title: {
        ru: '«Это странное слово КИНОЛОГ»: инструктор по дрессировке и спорту',
        sr: '„Ta čudna reč KINOLOG“: instruktor za dresuru i sport',
        en: '“That Strange Word Cynologist”: dog training & sport instructor',
      },
      excerpt: {
        ru: 'Почему практическая дрессировка и спорт с собаками — это живое ремесло, опирающееся на понимание поведения, мотивации и породных особенностей.',
        sr: 'Zašto su praktična dresura i sport sa psima živi zanat zasnovan na razumevanju ponašanja, motivacije i osobina rase.',
        en: 'Why practical dog training and sport is a real craft built on understanding behavior, motivation, and breed traits.',
      },
    },
    {
      category: 'method',
      image: '/assets/practice/plyusha.avif',
      id: 'DefDDZACRwX', type: 'reel',
      url: 'https://www.instagram.com/vakalovleonid/reel/DefDDZACRwX/',
      title: { ru: 'Плюша и автомобиль', sr: 'Pljuša i automobil', en: 'Plyusha and the car' },
    },
    {
      category: 'method',
      image: '/assets/practice/coast.avif',
      url: 'https://www.instagram.com/vakalovleonid/p/DeeI83siXUH/',
      title: { ru: 'Как я выбираю задачи', sr: 'Kako biram zadatke', en: 'Choosing a training goal' },
    },
    {
      id: 'DeOn8Ujiwsz',
      type: 'reel',
      category: 'sport',
      image: '/assets/practice/tai-training.avif',
      date: { ru: 'Reel · Окт 2026', sr: 'Reel · Okt 2026', en: 'Reel · Oct 2026' },
      url: 'https://www.instagram.com/vakalovleonid/reel/DeOn8Ujiwsz/',
      tag: { ru: 'Комплексная работа · ВНД', sr: 'Kompleksan rad · VND', en: 'Focus & Drive · VND' },
      subject: { ru: 'ВЕО Тай · Сильный ВНД', sr: 'VEO Taj · Jak VND', en: 'VEO Tai · High Drive' },
      title: {
        ru: 'ВЕО Тай: комплексная работа (сильный тип ВНД)',
        sr: 'VEO Taj: kompleksan rad (snažan tip nervnog sistema)',
        en: 'East European Shepherd Tai: focus & temperament session',
      },
      excerpt: {
        ru: 'Живая работа с кобелём восточно-европейской овчарки: контакт, выдержка и управление собакой с сильным типом нервной системы.',
        sr: 'Praktičan rad sa mužjakom istočnoevropskog ovčara: kontakt, stabilnost i kontrola psa snažnog tipa nervnog sistema.',
        en: 'Hands-on session with an East European Shepherd: clear engagement, steadiness, and channeling a high-drive temperament.',
      },
    },
    {
      category: 'method',
      image: '/assets/practice/archive.avif',
      url: 'https://www.instagram.com/vakalovleonid/p/Cx5xg1QqgOx/',
      title: { ru: 'Из архива инструктора', sr: 'Iz arhive instruktora', en: 'From the trainer’s archive' },
    },
    {
      category: 'sport',
      image: '/assets/practice/pitch-3.avif',
      video: '/assets/practice/pitch-3.mp4', duration: '0:23',
      url: 'https://t.me/montedog/12',
      title: { ru: 'Пробежка между конусами', sr: 'Trčanje između čunjeva', en: 'Running between cones' },
    },
    {
      id: 'Cx8dYmdK2x2',
      type: 'p',
      category: 'method',
      image: '/assets/real/fast-track-drug.jpg',
      date: { ru: 'Закреплено · Журнал «ДРУГ»', sr: 'Zakačeno · Časopis DRUG', en: 'Pinned · DRUG Magazine' },
      url: 'https://www.instagram.com/vakalovleonid/p/Cx8dYmdK2x2/',
      tag: { ru: 'Авторский спорт', sr: 'Autorski sport', en: 'Sport Founder' },
      subject: { ru: 'Дисциплина «Фаст-трек»', sr: 'Disciplina Fast-Track', en: 'Fast-Track Discipline' },
      title: {
        ru: '«Фаст — значит быстрый»: как создавалась дисциплина Фаст-трек',
        sr: '„Fast znači brz“: kako je nastala disciplina Fast-Track',
        en: '“Fast Means Quick”: creating the Fast-Track discipline',
      },
      excerpt: {
        ru: 'Доступная спортивная альтернатива профессиональному аджилити, объединившая полосу препятствий, зону выдержки и прикладное послушание.',
        sr: 'Pristupačna sportska alternativa profesionalnom agilitiju koja spaja prepreke, zonu poslušnosti i praktičnu kontrolu.',
        en: 'An accessible sport alternative to classic agility combining obstacles, stay-control zones, and practical obedience.',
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
    sr: ['viber', 'whatsapp', 'telegram'],
    en: ['whatsapp', 'viber', 'telegram'],
  };
  return byLang[lang] || byLang.ru;
}

const NUMBER_LOCALES = {
  ru: 'ru-RU',
  sr: 'sr-Latn-RS',
  en: 'en-US',
};

function formatNumber(amount, lang = 'ru') {
  return amount.toLocaleString(NUMBER_LOCALES[lang] || NUMBER_LOCALES.ru);
}

export function formatMoney(rsdAmount, currency = 'RSD', lang = 'ru') {
  if (currency === 'EUR') {
    const eur = Math.round(rsdAmount / SITE_CONFIG.rsdPerEur);
    return `~${formatNumber(eur, lang)} €`;
  }
  return `${formatNumber(rsdAmount, lang)} RSD`;
}

export function formatSecondaryMoney(rsdAmount, currency = 'RSD', lang = 'ru') {
  if (currency === 'EUR') {
    return `${formatNumber(rsdAmount, lang)} RSD`;
  }
  const eur = Math.round(rsdAmount / SITE_CONFIG.rsdPerEur);
  return `≈ ${formatNumber(eur, lang)} €`;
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
