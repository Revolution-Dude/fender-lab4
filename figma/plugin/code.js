/**
 * Fender · дизайн сайта для Figma (скрипт для плагина Scripter)
 *
 * ВЕРСИЯ ДЛЯ ПЛАГИНА (если Scripter недоступен):
 *   Figma Desktop → Plugins → Development → Import plugin from manifest… → figma/plugin/manifest.json,
 *   затем Plugins → Development → Fender design → Run.
 * Шаги ниже — для Scripter; для плагина достаточно указать SITE_URL.
 *   1. Figma → Plugins → найдите «Scripter» → Run.
 *   2. Нажмите «+» (новый скрипт), удалите пример, вставьте ВЕСЬ этот файл.
 *   3. В строке SITE_URL ниже укажите адрес вашего сайта на GitHub Pages
 *      (картинки гитар и логотип загружаются оттуда).
 *   4. Нажмите ▶ Run. Появится новая страница «Fender — дизайн сайта» с макетами:
 *      Desktop 1440, Mobile 390, корзина, касса (вход, продажа, добавление гитары)
 *      и лист со стилями (цвета, шрифты).
 *
 * Шрифты: Bebas Neue, IBM Plex Mono и Oswald (для кириллицы в заголовках) —
 * все есть в Figma (Google Fonts). Если шрифта нет, скрипт подставит Inter.
 */

// ⬇⬇⬇ адрес сайта, с которого брать картинки (со слэшем на конце)
const SITE_URL = 'https://revolution-dude.github.io/fender-lab4/';
const IS_PLUGIN = true;

/* ==========================================================================
   Дизайн-токены (те же, что в css/style.css)
   ========================================================================== */
const COLORS = {
  tan: '#D7B07D',
  amber: '#F8C57D',
  pill: '#FFDEB2',
  pillHover: '#ECCDA3',
  pillText: '#756652',
  text: '#635139',
  ink: '#000000',
  soft: '#F5E4CB',
  soft2: '#EFD7B0',
  dark: '#2D241A',
  cream: '#FFEBCF',
  error: '#B3261E',
  ok: '#2E7D32',
  warn: '#A15C00',
  white: '#FFFFFF',
};

const PRODUCTS = [
  { slug: 'stratocaster', name: 'Stratocaster', type: 'guitar', price: 346000, stock: 6, text: 'Универсальный звук и комфорт для любой сцены' },
  { slug: 'telecaster', name: 'Telecaster', type: 'guitar', price: 329000, stock: 5, text: 'Яркий прямой тембр для рока и кантри' },
  { slug: 'jazzmaster', name: 'Jazzmaster', type: 'guitar', price: 385000, stock: 3, text: 'Мягкий объёмный звук с характером' },
  { slug: 'mustang', name: 'Mustang', type: 'guitar', price: 298000, stock: 4, text: 'Компактный корпус и живая атака' },
  { slug: 'jazz-bass', name: 'Jazz Bass', type: 'bass', price: 372000, stock: 2, text: 'Тёплый и чёткий бас для любого жанра' },
  { slug: 'precision-bass', name: 'Precision Bass', type: 'bass', price: 361000, stock: 5, text: 'Классика баса: плотный мощный низ' },
];

const DEALERS = [
  { city: 'Almaty', address: 'пр. Абая, 150', phone: '+7 700 000 00 01', hours: 'Ежедневно 10:00–20:00' },
  { city: 'Astana', address: 'пр. Туран, 37', phone: '+7 700 000 00 02', hours: 'Ежедневно 10:00–20:00' },
  { city: 'Shymkent', address: 'ул. Кунаева, 12', phone: '+7 700 000 00 03', hours: 'Ежедневно 10:00–19:00' },
  { city: 'Karaganda', address: 'пр. Бухар-Жырау, 54', phone: '+7 700 000 00 04', hours: 'Пн–Сб 11:00–19:00' },
];

const ICONS = {
  search: '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none" stroke="#000" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="20" cy="20" r="13"/><path d="M30 30l13 13"/></svg>',
  cart: '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48" fill="none" stroke="#000" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7h6l5 24h22l5-17H11"/><circle cx="18" cy="40" r="2.5"/><circle cx="33" cy="40" r="2.5"/></svg>',
  burger: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round"><path d="M1 5h22M1 12h22M1 19h22"/></svg>',
  chevron: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#635139" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9l7 7 7-7"/></svg>',
  close: '<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#635139" stroke-width="2.2" stroke-linecap="round"><path d="M4 4l16 16M20 4L4 20"/></svg>',
  check: '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#FFEBCF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l5 5 9-10"/></svg>',
};

/* ==========================================================================
   Помощники
   ========================================================================== */
const log = (...args) => {
  if (typeof print === 'function') print(...args); // print есть в Scripter
  else console.log(...args);
};

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return { r: parseInt(h.slice(0, 2), 16) / 255, g: parseInt(h.slice(2, 4), 16) / 255, b: parseInt(h.slice(4, 6), 16) / 255 };
}

const solid = (hex, opacity = 1) => ({ type: 'SOLID', color: hexToRgb(hex), opacity });

// Линейный градиент как в CSS: linear-gradient(<deg>, a <p1>, b <p2>)
function cssLinear(deg, stops) {
  const rad = (deg * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  return {
    type: 'GRADIENT_LINEAR',
    gradientTransform: [
      [dx, -dy, 0.5 - 0.5 * (dx - dy)],
      [dy, dx, 0.5 - 0.5 * (dy + dx)],
    ],
    gradientStops: stops.map(([hex, position, a = 1]) => ({ position, color: { ...hexToRgb(hex), a } })),
  };
}

const HERO_GRADIENT = () => cssLinear(122, [[COLORS.tan, 0.33], [COLORS.amber, 0.85]]);

const GLOW = () => ({
  type: 'GRADIENT_RADIAL',
  gradientTransform: [[1, 0, 0], [0, 1, 0]],
  gradientStops: [
    { position: 0, color: { r: 1, g: 243 / 255, b: 224 / 255, a: 0.9 } },
    { position: 0.68, color: { r: 1, g: 243 / 255, b: 224 / 255, a: 0 } },
  ],
});

const shadow = (y, blur, hex, a) => ({
  type: 'DROP_SHADOW', color: { ...hexToRgb(hex), a }, offset: { x: 0, y }, radius: blur, spread: 0, visible: true, blendMode: 'NORMAL',
});

/* ---------- Шрифты ---------- */
const FONT = {};
async function pickFont(key, candidates) {
  for (const font of candidates) {
    try {
      await figma.loadFontAsync(font);
      FONT[key] = font;
      return;
    } catch (error) {
      /* пробуем следующий */
    }
  }
  throw new Error(`Не удалось загрузить шрифт для «${key}»`);
}

async function loadFonts() {
  await pickFont('fallback', [{ family: 'Inter', style: 'Regular' }, { family: 'Roboto', style: 'Regular' }]);
  await pickFont('head', [{ family: 'Bebas Neue', style: 'Regular' }, FONT.fallback]);
  await pickFont('headCyr', [{ family: 'Oswald', style: 'Medium' }, { family: 'Oswald', style: 'Regular' }, { family: 'Roboto Condensed', style: 'Bold' }, FONT.fallback]);
  await pickFont('body', [{ family: 'IBM Plex Mono', style: 'Regular' }, { family: 'Roboto Mono', style: 'Regular' }, FONT.fallback]);
  await pickFont('bodyMed', [{ family: 'IBM Plex Mono', style: 'Medium' }, FONT.body]);
}

/* ---------- Картинки ---------- */
const imageCache = new Map();
let imagesFailed = 0;
async function imageHash(path) {
  if (imageCache.has(path)) return imageCache.get(path);
  let hash = null;
  if (!/ВАШ-ЛОГИН/.test(SITE_URL)) {
    try {
      const image = await figma.createImageAsync(SITE_URL + path);
      hash = image.hash;
    } catch (error) {
      imagesFailed += 1;
    }
  }
  imageCache.set(path, hash);
  return hash;
}

/* ---------- Узлы ---------- */
function frame(name, o = {}, parent) {
  const f = figma.createFrame();
  f.name = name;
  f.fills = o.fill ? (Array.isArray(o.fill) ? o.fill : [o.fill]) : [];
  f.clipsContent = Boolean(o.clip);
  if (o.layout) {
    f.layoutMode = o.layout; // 'VERTICAL' | 'HORIZONTAL'
    f.itemSpacing = o.gap || 0;
    const [pt, pr, pb, pl] = Array.isArray(o.pad) ? (o.pad.length === 2 ? [o.pad[0], o.pad[1], o.pad[0], o.pad[1]] : o.pad) : [o.pad || 0, o.pad || 0, o.pad || 0, o.pad || 0];
    f.paddingTop = pt;
    f.paddingRight = pr;
    f.paddingBottom = pb;
    f.paddingLeft = pl;
    f.primaryAxisAlignItems = o.justify || 'MIN';
    f.counterAxisAlignItems = o.align || 'MIN';
  }
  f.resize(o.w || 100, o.h || 100);
  // режимы размеров задаём ПОСЛЕ resize: resize переключает auto layout в FIXED
  if (o.layout) {
    f.primaryAxisSizingMode = o.hug === false ? 'FIXED' : 'AUTO';
    f.counterAxisSizingMode = o.hugCross ? 'AUTO' : 'FIXED';
  }
  if (o.radius) f.cornerRadius = o.radius;
  if (o.stroke) {
    f.strokes = [solid(o.stroke, o.strokeOpacity || 1)];
    f.strokeWeight = o.strokeWeight || 2;
    f.strokeAlign = 'INSIDE';
  }
  if (o.effects) f.effects = o.effects;
  if (o.opacity !== undefined) f.opacity = o.opacity;
  if (parent) attach(parent, f, o);
  return f;
}

// добавить в родителя и настроить поведение внутри auto layout
function attach(parent, node, o = {}) {
  parent.appendChild(node);
  if (parent.layoutMode && parent.layoutMode !== 'NONE') {
    if (o.stretch) node.layoutAlign = 'STRETCH';
    if (o.grow) node.layoutGrow = 1;
    if (o.absolute) {
      node.layoutPositioning = 'ABSOLUTE';
    }
  }
  if (o.x !== undefined) node.x = o.x;
  if (o.y !== undefined) node.y = o.y;
}

const hasCyrillic = (s) => /[А-Яа-яЁё]/.test(s);

function text(str, o = {}, parent) {
  const t = figma.createText();
  const head = o.font === 'head';
  const fontName = head ? (hasCyrillic(str) ? FONT.headCyr : FONT.head) : o.font === 'bodyMed' ? FONT.bodyMed : FONT.body;
  t.fontName = fontName;
  t.characters = head || o.upper ? str.toUpperCase() : str;
  t.fontSize = o.size || 16;
  t.fills = [solid(o.color || COLORS.text, o.opacity === undefined ? 1 : o.opacity)];
  if (o.lh) t.lineHeight = { unit: 'PIXELS', value: o.lh };
  else if (head) t.lineHeight = { unit: 'PERCENT', value: 100 };
  else t.lineHeight = { unit: 'PERCENT', value: 150 };
  if (o.ls) t.letterSpacing = { unit: 'PERCENT', value: o.ls };
  if (o.align) t.textAlignHorizontal = o.align;
  if (o.underline) t.textDecoration = 'UNDERLINE';
  t.name = o.name || str.slice(0, 40);
  if (o.w) {
    t.textAutoResize = 'HEIGHT';
    t.resize(o.w, t.height);
  } else {
    t.textAutoResize = 'WIDTH_AND_HEIGHT';
  }
  if (parent) attach(parent, t, o);
  if (o.stretch && t.textAutoResize !== 'HEIGHT') t.textAutoResize = 'HEIGHT';
  return t;
}

function icon(svg, size, parent, o = {}) {
  const node = figma.createNodeFromSvg(svg);
  node.name = o.name || 'icon';
  node.resize(size, size);
  if (parent) attach(parent, node, o);
  return node;
}

async function picture(path, w, h, parent, o = {}) {
  const r = figma.createRectangle();
  r.name = o.name || path;
  r.resize(w, h);
  const hash = await imageHash(path);
  if (hash) {
    r.fills = [{ type: 'IMAGE', scaleMode: o.mode || 'FIT', imageHash: hash }];
  } else {
    // заглушка, если картинку не удалось загрузить
    r.fills = [solid(COLORS.white, 0.35)];
    r.dashPattern = [6, 6];
    r.strokes = [solid(COLORS.text, 0.5)];
    r.strokeWeight = 1;
  }
  if (o.radius) r.cornerRadius = o.radius;
  if (o.effects) r.effects = o.effects;
  if (o.opacity !== undefined) r.opacity = o.opacity;
  if (parent) attach(parent, r, o);
  return r;
}

// «Пилюля» / кнопка
function pill(label, o = {}, parent) {
  const b = frame(o.name || `Button / ${label}`, {
    layout: 'HORIZONTAL', justify: 'CENTER', align: 'CENTER', hug: o.w === undefined, hugCross: false,
    pad: [0, o.padX === undefined ? 32 : o.padX], w: o.w || 100, h: o.h || 52, radius: 999,
    fill: o.outline ? null : solid(o.bg || COLORS.pill), stroke: o.outline ? (o.strokeColor || COLORS.text) : null, strokeWeight: 2,
  }, parent);
  if (o.w !== undefined) b.primaryAxisSizingMode = 'FIXED';
  text(label, { font: o.font || 'head', size: o.size || 28, color: o.color || COLORS.text, ls: o.font === 'body' ? 0 : 2 }, b);
  if (parent && o.stretch) b.layoutAlign = 'STRETCH';
  return b;
}

const price = (n) => `${new Intl.NumberFormat('ru-RU').format(n).replace(/ /g, ' ')} ₸`;

/* ==========================================================================
   Блоки сайта
   ========================================================================== */
async function header(parent, width, { mobile = false } = {}) {
  const u = width / 100;
  const h = frame('Header', {
    layout: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: 'CENTER', hug: false,
    w: width, h: mobile ? 64 : u * 13.3, pad: mobile ? [0, 8, 0, 16] : [0, u * 3.6, 0, u * 3.2],
  }, parent);
  await picture('images/logo.png', mobile ? 96 : u * 21.7, (mobile ? 96 : u * 21.7) * (342 / 888), h, { name: 'Logo' });
  const right = frame('Header / right', { layout: 'HORIZONTAL', align: 'CENTER', gap: mobile ? 0 : u * 1.1, hugCross: true }, h);
  right.primaryAxisSizingMode = 'AUTO';
  if (!mobile) {
    const nav = frame('Nav', { layout: 'HORIZONTAL', align: 'CENTER', gap: u * 3.6, hugCross: true }, right);
    ['PRODUCTS', 'DEALERS', 'ABOUT'].forEach((label) => {
      pill(label, { w: u * 14.3, h: Math.max(44, u * 3.6), size: Math.max(20, u * 1.8), color: COLORS.pillText, padX: u * 1.6 }, nav);
    });
    icon(ICONS.search, u * 4.6, right, { name: 'Search' });
  }
  icon(ICONS.cart, mobile ? 44 : u * 4.6, right, { name: 'Cart' });
  if (mobile) icon(ICONS.burger, 44, right, { name: 'Burger' });
  return h;
}

async function heroDesktop(parent, width) {
  const u = width / 100;
  const hero = frame('Hero', { w: width, h: u * 71.1, fill: HERO_GRADIENT(), clip: true }, parent);
  const glow = figma.createEllipse();
  glow.name = 'Glow';
  glow.resize(u * 48, u * 48);
  glow.fills = [GLOW()];
  hero.appendChild(glow);
  glow.x = u * 36;
  glow.y = u * 12;

  // крупная надпись за гитарой: вторая строка сдвинута вправо на 3.2u
  const line1 = text('Fender', { font: 'head', size: u * 9, lh: u * 9 * 0.92, opacity: 0.92, name: 'Display / line 1' }, hero);
  line1.x = u * 41.3;
  line1.y = u * 17.7;
  const line2 = text('Stratocaster', { font: 'head', size: u * 9, lh: u * 9 * 0.92, opacity: 0.92, name: 'Display / line 2' }, hero);
  line2.x = u * (41.3 + 3.2);
  line2.y = u * 17.7 + u * 9 * 0.92;

  const gw = u * 30.2;
  const gh = gw * (983 / 674);
  const reflection = await picture('images/stratocaster.png', gw, gh, hero, { name: 'Guitar reflection', opacity: 0.22, effects: [{ type: 'LAYER_BLUR', radius: 10, visible: true }] });
  reflection.relativeTransform = [[1, 0, u * 50.1], [0, -1, u * 58 + gh]];
  await picture('images/stratocaster.png', gw, gh, hero, { name: 'Guitar', x: u * 50.1, y: u * 15.3, effects: [shadow(12, 18, COLORS.text, 0.35)] });

  const info = frame('Hero / info', { layout: 'VERTICAL', gap: u * 1.4, w: u * 30, hugCross: false }, hero);
  text('Stratocaster', { font: 'head', size: u * 5 }, info);
  text('Настоящая икона рок-н-ролла. Эта модель сочетает в себе невероятный комфорт при игре, универсальный звучащий корпус и тот самый глубокий, сочный тембр, за который музыканты по всему миру выбирают', { size: Math.max(14, u * 1.9), lh: Math.max(14, u * 1.9) * 1.45, w: u * 30 }, info);
  const buy = frame('Hero / buy', { layout: 'HORIZONTAL', align: 'CENTER', gap: u * 1.4, hugCross: true }, info);
  buy.primaryAxisSizingMode = 'AUTO';
  text(price(346000), { font: 'head', size: u * 4.4 }, buy);
  pill('Buy now', { h: u * 6, padX: u * 4.4, size: u * 3.3 }, buy);
  info.x = u * 4.6;
  info.y = hero.height - u * 9 - info.height;

  const head = await header(hero, width);
  head.x = 0;
  head.y = 0;
  return hero;
}

async function heroMobile(parent, width) {
  const m = width / 100;
  const hero = frame('Hero (mobile)', { layout: 'VERTICAL', w: width, fill: HERO_GRADIENT(), clip: true }, parent);
  await header(hero, width, { mobile: true });
  const stage = frame('Hero / stage', { w: width, h: m * 112, clip: true }, hero);
  const glow = figma.createEllipse();
  glow.name = 'Glow';
  glow.resize(m * 84, m * 84);
  glow.fills = [GLOW()];
  stage.appendChild(glow);
  glow.x = m * 8;
  glow.y = 0;
  const l1 = text('Fender', { font: 'head', size: m * 13.1, lh: m * 13.1 * 0.9, opacity: 0.92 }, stage);
  l1.x = m * 25;
  l1.y = m * 27.7;
  const l2 = text('Stratocaster', { font: 'head', size: m * 13.1, lh: m * 13.1 * 0.9, opacity: 0.92 }, stage);
  l2.x = m * 20;
  l2.y = l1.y + m * 13.1 * 0.9;
  const gw = m * 67;
  const gh = gw * (983 / 674);
  await picture('images/stratocaster.png', gw, gh, stage, { name: 'Guitar', x: m * 17, y: m * 11, effects: [shadow(12, 18, COLORS.text, 0.35)] });
  const info = frame('Hero / info', { layout: 'VERTICAL', gap: 12, w: width, pad: [0, m * 7.7, m * 20, m * 7.7] }, hero);
  text('Stratocaster', { font: 'head', size: m * 11.3 }, info);
  text('Настоящая икона рок-н-ролла. Эта модель сочетает в себе невероятный комфорт при игре, универсальный звучащий корпус и тот самый глубокий, сочный тембр', { size: 15, stretch: true }, info);
  const buy = frame('Hero / buy', { layout: 'HORIZONTAL', align: 'CENTER', gap: 12, hugCross: true }, info);
  buy.primaryAxisSizingMode = 'AUTO';
  text(price(346000), { font: 'head', size: m * 10.2 }, buy);
  pill('Buy now', { h: m * 13.3, padX: m * 7, size: m * 8.2 }, buy);
  return hero;
}

function sectionHead(parent, title, lead, width) {
  const head = frame('Section head', { layout: 'VERTICAL', gap: 8, w: width }, parent);
  head.layoutAlign = 'STRETCH';
  text(title, { font: 'head', size: width > 600 ? 72 : 44 }, head);
  if (lead) text(lead, { size: 16, w: Math.min(width, 620) }, head);
  return head;
}

function chips(parent, labels) {
  const row = frame('Chips', { layout: 'HORIZONTAL', gap: 12, hugCross: true }, parent);
  row.primaryAxisSizingMode = 'AUTO';
  labels.forEach((label, i) => {
    const active = i === 0;
    const chip = pill(label, { h: 44, padX: 22, size: 20, outline: !active, bg: COLORS.text, color: active ? COLORS.cream : COLORS.text }, row);
    if (active) {
      chip.fills = [solid(COLORS.text)];
      chip.strokes = [solid(COLORS.text)];
    }
  });
  return row;
}

function stockLabel(stock) {
  if (stock <= 0) return ['Нет в наличии', COLORS.error];
  if (stock <= 2) return [`Осталось ${stock} шт. — успейте купить`, COLORS.warn];
  return [`В наличии: ${stock} шт.`, COLORS.text];
}

async function productCard(parent, p, width) {
  const card = frame(`Card / ${p.name}`, { layout: 'VERTICAL', gap: 14, w: width, pad: [16, 16, 20, 16], radius: 28, fill: solid(COLORS.white, 0.6) }, parent);
  const media = frame('Card / media', { layout: 'VERTICAL', justify: 'CENTER', align: 'CENTER', hug: false, w: width - 32, h: (width - 32) * 0.75, pad: 12, radius: 20, fill: HERO_GRADIENT(), clip: true }, card);
  media.layoutAlign = 'STRETCH';
  await picture(`images/${p.slug}.png`, width - 56, (width - 32) * 0.75 - 24, media, { name: 'Photo' });
  const body = frame('Card / body', { layout: 'VERTICAL', gap: 8, w: width - 32 }, card);
  body.layoutAlign = 'STRETCH';
  text(p.name, { font: 'head', size: 32 }, body);
  text(p.text, { size: 14, stretch: true }, body);
  const [label, color] = stockLabel(p.stock);
  text(label, { font: 'bodyMed', size: 13, color }, body);
  const buy = frame('Card / buy', { layout: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: 'CENTER', w: width - 32, pad: [8, 0, 0, 0], hugCross: true }, body);
  buy.primaryAxisSizingMode = 'FIXED';
  buy.layoutAlign = 'STRETCH';
  text(price(p.price), { font: 'head', size: 32 }, buy);
  pill('Buy now', { h: 44, padX: 24, size: 24 }, buy);
  return card;
}

async function products(parent, width, cols) {
  const gutter = width >= 1024 ? 80 : 16;
  const inner = width - gutter * 2;
  const section = frame('Section / Products', { layout: 'VERTICAL', gap: 24, w: width, pad: [width >= 1024 ? 96 : 64, gutter], fill: solid(COLORS.soft) }, parent);
  sectionHead(section, 'Popular models', 'Выберите свою модель: от классики 50-х до современных версий.', inner);
  chips(section, ['All', 'Guitars', 'Basses']);
  const live = frame('Live badge', { layout: 'HORIZONTAL', align: 'CENTER', gap: 10, hugCross: true }, section);
  live.primaryAxisSizingMode = 'AUTO';
  const dot = figma.createEllipse();
  dot.resize(10, 10);
  dot.fills = [solid(COLORS.ok)];
  live.appendChild(dot);
  text('Цены и наличие обновляются в реальном времени', { size: 13 }, live);

  const gap = width >= 640 ? 24 : 16;
  const cardW = (inner - gap * (cols - 1)) / cols;
  const grid = frame('Cards', { layout: 'VERTICAL', gap, w: inner }, section);
  for (let i = 0; i < PRODUCTS.length; i += cols) {
    const row = frame('Cards / row', { layout: 'HORIZONTAL', gap, w: inner, hugCross: true }, grid);
    row.primaryAxisSizingMode = 'FIXED';
    for (const p of PRODUCTS.slice(i, i + cols)) {
      await productCard(row, p, cardW);
    }
  }
  return section;
}

function input(parent, label, placeholder, o = {}) {
  const field = frame(`Field / ${label}`, { layout: 'VERTICAL', gap: 6, w: o.w || 300 }, parent);
  field.layoutAlign = 'STRETCH';
  if (label) text(label, { size: 14, color: o.labelColor || COLORS.text }, field);
  const box = frame('Input', {
    layout: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: o.area ? 'MIN' : 'CENTER', hug: false,
    w: o.w || 300, h: o.area ? 120 : 56, pad: o.area ? [16, 24] : [0, 24], radius: o.area ? 24 : 999,
    fill: solid(o.bg || COLORS.white, o.bg ? 1 : 0.65), stroke: o.stroke || COLORS.text,
  }, field);
  box.layoutAlign = 'STRETCH';
  text(placeholder, { size: 16, color: COLORS.text, opacity: o.value ? 1 : 0.65 }, box);
  if (o.select) icon(ICONS.chevron, 20, box);
  return field;
}

function checkbox(parent, label, checked = false) {
  const row = frame('Checkbox', { layout: 'HORIZONTAL', align: 'MIN', gap: 12, hugCross: true }, parent);
  row.primaryAxisSizingMode = 'AUTO';
  const box = frame('Box', { layout: 'HORIZONTAL', justify: 'CENTER', align: 'CENTER', hug: false, w: 24, h: 24, radius: 6, stroke: COLORS.text, fill: checked ? solid(COLORS.text) : solid(COLORS.white, 0.65) }, row);
  if (checked) icon(ICONS.check, 14, box);
  text(label, { size: 14 }, row);
  return row;
}

function dealerCard(parent, d, width, wide) {
  const card = frame(`Dealer / ${d.city}`, { layout: wide ? 'HORIZONTAL' : 'VERTICAL', justify: 'SPACE_BETWEEN', align: wide ? 'CENTER' : 'MIN', gap: 12, w: width, pad: 24, radius: 24, fill: solid(COLORS.white, 0.6), hugCross: true }, parent);
  card.primaryAxisSizingMode = wide ? 'FIXED' : 'AUTO';
  card.counterAxisSizingMode = wide ? 'AUTO' : 'FIXED';
  const info = frame('Dealer / info', { layout: 'VERTICAL', gap: 12, hugCross: true }, card);
  info.counterAxisSizingMode = 'AUTO';
  text(d.city, { font: 'head', size: 32 }, info);
  const addr = frame('Address', { layout: 'VERTICAL', gap: 0, hugCross: true }, info);
  addr.counterAxisSizingMode = 'AUTO';
  text(d.address, { size: 14 }, addr);
  text(d.phone, { size: 14, underline: true }, addr);
  text(d.hours, { size: 14 }, addr);
  pill('Contact', { h: 44, padX: 24, size: 24, outline: true }, card);
  return card;
}

function contactForm(parent, width, pad) {
  const form = frame('Form / Contact a dealer', { layout: 'VERTICAL', gap: 16, w: width, pad, radius: 28, fill: solid(COLORS.white, 0.6) }, parent);
  text('Contact a dealer', { font: 'head', size: 36 }, form);
  const w = width - pad * 2;
  input(form, 'Имя', 'Ваше имя', { w });
  input(form, 'Телефон', '+7 700 000 00 00', { w });
  input(form, 'Email', 'name@example.com', { w });
  input(form, 'Город', 'Выберите город', { w, select: true, value: true });
  input(form, 'Сообщение', 'Чем мы можем помочь?', { w, area: true });
  checkbox(form, 'Согласен на обработку персональных данных');
  pill('Send', { stretch: true, w, h: 52 }, form);
  return form;
}

function dealers(parent, width) {
  const desktop = width >= 1024;
  const gutter = desktop ? 80 : 16;
  const inner = width - gutter * 2;
  const section = frame('Section / Dealers', { layout: 'VERTICAL', gap: 24, w: width, pad: [desktop ? 96 : 64, gutter], fill: solid(COLORS.soft2) }, parent);
  sectionHead(section, 'Dealers', 'Найдите официального дилера в вашем городе и оставьте заявку.', inner);
  chips(section, desktop ? ['All cities', 'Almaty', 'Astana', 'Shymkent', 'Karaganda'] : ['All cities', 'Almaty', 'Astana']);
  const layout = frame('Dealers / layout', { layout: desktop ? 'HORIZONTAL' : 'VERTICAL', gap: desktop ? 32 : 24, w: inner, hugCross: true }, section);
  layout.primaryAxisSizingMode = desktop ? 'FIXED' : 'AUTO';
  layout.counterAxisSizingMode = desktop ? 'AUTO' : 'FIXED';
  const colW = desktop ? (inner - 32) / 2 : inner;
  const list = frame('Dealer list', { layout: 'VERTICAL', gap: 12, w: colW }, layout);
  DEALERS.forEach((d) => dealerCard(list, d, colW, width >= 640));
  contactForm(layout, colW, desktop ? 40 : 24);
  return section;
}

function about(parent, width) {
  const desktop = width >= 1024;
  const gutter = desktop ? 80 : 16;
  const inner = width - gutter * 2;
  const section = frame('Section / About', { layout: 'VERTICAL', gap: 32, w: width, pad: [desktop ? 96 : 64, gutter], fill: solid(COLORS.soft) }, parent);
  sectionHead(section, 'About Fender', null, inner);
  const layout = frame('About / layout', { layout: desktop ? 'HORIZONTAL' : 'VERTICAL', gap: desktop ? 64 : 24, w: inner, hugCross: true }, section);
  layout.primaryAxisSizingMode = desktop ? 'FIXED' : 'AUTO';
  layout.counterAxisSizingMode = desktop ? 'AUTO' : 'FIXED';
  const leftW = desktop ? (inner - 64) / 2.2 : inner;
  const rightW = desktop ? inner - 64 - leftW : inner;
  text('Fender основана Лео Фендером в 1946 году в Калифорнии. Электрогитары и басы бренда звучат на сценах по всему миру: от маленьких клубов до стадионов. Наш магазин собирает лучшие модели в одном месте и помогает найти дилера рядом с вами.', { size: 16, w: Math.min(leftW, 600) }, layout);
  const stats = frame('Stats', { layout: 'VERTICAL', gap: 16, w: rightW }, layout);
  [['1946', 'год основания компании'], ['1951', 'Precision Bass: первый серийный электробас'], ['1954', 'дебют Stratocaster']].forEach(([value, label]) => {
    const item = frame(`Stat / ${value}`, { layout: 'VERTICAL', gap: 4, w: rightW, pad: 24, radius: 24, fill: solid(COLORS.white, 0.6) }, stats);
    item.layoutAlign = 'STRETCH';
    text(value, { font: 'head', size: 56 }, item);
    text(label, { size: 14 }, item);
  });
  return section;
}

function footer(parent, width) {
  const desktop = width >= 1024;
  const gutter = desktop ? 80 : 16;
  const inner = width - gutter * 2;
  const f = frame('Footer', { layout: 'VERTICAL', gap: 40, w: width, pad: [desktop ? 72 : 48, gutter, desktop ? 40 : 32, gutter], fill: solid(COLORS.dark) }, parent);
  const grid = frame('Footer / grid', { layout: desktop ? 'HORIZONTAL' : 'VERTICAL', gap: desktop ? 48 : 32, w: inner, hugCross: true }, f);
  grid.primaryAxisSizingMode = desktop ? 'FIXED' : 'AUTO';
  grid.counterAxisSizingMode = desktop ? 'AUTO' : 'FIXED';
  const ratios = [1.3, 0.8, 1.2, 1.3];
  const sum = ratios.reduce((a, b) => a + b, 0);
  const colW = (i) => (desktop ? ((inner - 48 * 3) * ratios[i]) / sum : inner);
  const col = (name, i) => frame(`Footer / ${name}`, { layout: 'VERTICAL', gap: 12, w: colW(i) }, grid);

  const brand = col('brand', 0);
  text('Fender', { font: 'head', size: 48, color: COLORS.cream }, brand);
  text('Электрогитары и басы для музыкантов, которые любят живой звук.', { size: 14, color: COLORS.cream, stretch: true }, brand);

  const menu = col('menu', 1);
  text('Menu', { font: 'head', size: 24, color: COLORS.cream, ls: 2 }, menu);
  ['PRODUCTS', 'DEALERS', 'ABOUT'].forEach((item) => text(item, { size: 14, color: COLORS.cream }, menu));

  const contacts = col('contacts', 2);
  text('Contacts', { font: 'head', size: 24, color: COLORS.cream, ls: 2 }, contacts);
  ['info@fender-demo.kz', '+7 700 000 00 00', 'Алматы, пр. Абая, 150'].forEach((item) => text(item, { size: 14, color: COLORS.cream }, contacts));

  const news = col('newsletter', 3);
  text('Newsletter', { font: 'head', size: 24, color: COLORS.cream, ls: 2 }, news);
  input(news, 'Email для новостей', 'name@example.com', { w: colW(3), bg: COLORS.cream, stroke: COLORS.cream, labelColor: COLORS.cream });
  pill('Join', { h: 52 }, news);

  const copy = frame('Footer / copy', { layout: 'HORIZONTAL', gap: 8, w: inner, pad: [20, 0, 0, 0], hugCross: true }, f);
  copy.primaryAxisSizingMode = 'FIXED';
  copy.strokes = [solid(COLORS.cream, 0.25)];
  copy.strokeTopWeight = 1;
  copy.strokeBottomWeight = 0;
  copy.strokeLeftWeight = 0;
  copy.strokeRightWeight = 0;
  text('© 2026 Fender · учебный проект ·', { size: 13, color: COLORS.cream }, copy);
  text('Вход для сотрудников (касса)', { size: 13, color: COLORS.cream, underline: true }, copy);
  return f;
}

/* ==========================================================================
   Страницы
   ========================================================================== */
async function homeDesktop(x) {
  const W = 1440;
  const page = frame('Desktop 1440 — Главная', { layout: 'VERTICAL', w: W, fill: solid(COLORS.soft) });
  page.x = x;
  page.y = 0;
  await heroDesktop(page, W);
  await products(page, W, 3);
  dealers(page, W);
  about(page, W);
  footer(page, W);
  return page;
}

async function homeMobile(x) {
  const W = 390;
  const page = frame('Mobile 390 — Главная', { layout: 'VERTICAL', w: W, fill: solid(COLORS.soft) });
  page.x = x;
  page.y = 0;
  await heroMobile(page, W);
  await products(page, W, 1);
  dealers(page, W);
  about(page, W);
  footer(page, W);
  return page;
}

async function cartModal(x) {
  const W = 720;
  const wrap = frame('Modal — Корзина', { layout: 'VERTICAL', justify: 'CENTER', align: 'CENTER', w: 1440, h: 1100, hug: false, fill: solid(COLORS.dark, 0.6) });
  wrap.x = x;
  wrap.y = 0;
  const box = frame('Cart', { layout: 'VERTICAL', gap: 16, w: W, pad: 32, radius: 28, fill: solid(COLORS.soft) }, wrap);
  const head = frame('Modal / head', { layout: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: 'CENTER', w: W - 64, hugCross: true }, box);
  head.primaryAxisSizingMode = 'FIXED';
  text('Your cart', { font: 'head', size: 40 }, head);
  const close = frame('Close', { layout: 'HORIZONTAL', justify: 'CENTER', align: 'CENTER', hug: false, w: 44, h: 44, radius: 22, stroke: COLORS.text }, head);
  icon(ICONS.close, 22, close);

  for (const [p, qty] of [[PRODUCTS[2], 2], [PRODUCTS[4], 1]]) {
    const item = frame(`Cart item / ${p.name}`, { layout: 'HORIZONTAL', align: 'CENTER', gap: 16, w: W - 64, pad: 12, radius: 20, fill: solid(COLORS.white, 0.6), hugCross: true }, box);
    item.primaryAxisSizingMode = 'FIXED';
    const media = frame('Thumb', { w: 96, h: 96, radius: 14, fill: HERO_GRADIENT(), clip: true }, item);
    await picture(`images/${p.slug}.png`, 96, 96, media, { name: 'Photo', x: 0, y: 0 });
    const info = frame('Info', { layout: 'VERTICAL', gap: 6, w: 400, hugCross: true }, item);
    info.counterAxisSizingMode = 'AUTO';
    text(p.name, { font: 'head', size: 24 }, info);
    text(`${price(p.price)} × ${qty} = ${price(p.price * qty)}`, { size: 14 }, info);
    const qtyRow = frame('Qty', { layout: 'HORIZONTAL', align: 'CENTER', gap: 8, hugCross: true }, info);
    qtyRow.primaryAxisSizingMode = 'AUTO';
    ['−', String(qty), '+'].forEach((label, i) => {
      if (i === 1) {
        text(label, { size: 16 }, qtyRow);
        return;
      }
      const b = frame('Round button', { layout: 'HORIZONTAL', justify: 'CENTER', align: 'CENTER', hug: false, w: 44, h: 44, radius: 22, stroke: COLORS.text }, qtyRow);
      text(label, { size: 20 }, b);
    });
    text('Удалить', { size: 13, underline: true }, qtyRow);
  }

  const total = frame('Total', { layout: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: 'CENTER', w: W - 64, pad: [8, 0, 0, 0], hugCross: true }, box);
  total.primaryAxisSizingMode = 'FIXED';
  total.strokes = [solid(COLORS.text)];
  total.strokeTopWeight = 2;
  total.strokeBottomWeight = 0;
  total.strokeLeftWeight = 0;
  total.strokeRightWeight = 0;
  text('Итого', { font: 'head', size: 28 }, total);
  text(price(PRODUCTS[2].price * 2 + PRODUCTS[4].price), { font: 'head', size: 28 }, total);

  text('Delivery', { font: 'head', size: 28 }, box);
  input(box, 'Имя', 'Ваше имя', { w: W - 64 });
  input(box, 'Телефон', '+7 700 000 00 00', { w: W - 64 });
  input(box, 'Адрес доставки', 'Город, улица, дом', { w: W - 64 });
  text('Оплата при получении. Мы позвоним, чтобы подтвердить заказ.', { size: 13 }, box);
  pill('Checkout', { h: 52 }, box);

  // всплывающее уведомление
  const toastNode = frame('Toast / success', { layout: 'HORIZONTAL', align: 'CENTER', gap: 12, w: 520, pad: [12, 12, 12, 20], radius: 22, fill: solid(COLORS.dark), hugCross: true, effects: [shadow(12, 32, COLORS.dark, 0.35)] }, wrap);
  toastNode.primaryAxisSizingMode = 'FIXED';
  toastNode.strokes = [solid('#7BC67E')];
  toastNode.strokeLeftWeight = 6;
  toastNode.strokeTopWeight = 0;
  toastNode.strokeRightWeight = 0;
  toastNode.strokeBottomWeight = 0;
  const tt = text('Jazzmaster: добавлено в корзину (2 шт.)', { size: 14, color: COLORS.cream }, toastNode);
  tt.layoutGrow = 1;
  pill('Открыть корзину', { h: 36, padX: 14, size: 13, font: 'body' }, toastNode);
  return wrap;
}

/* ---------- Касса ---------- */
function kassaTopbar(parent, width) {
  const bar = frame('Topbar', { layout: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: 'CENTER', w: width, pad: [16, 0], hugCross: true }, parent);
  bar.primaryAxisSizingMode = 'FIXED';
  bar.layoutAlign = 'STRETCH';
  return bar;
}

async function kassaPos(x) {
  const W = 1440;
  const app = frame('Касса — Продажа', { layout: 'VERTICAL', gap: 16, w: W, pad: [0, 24, 48, 24], fill: solid(COLORS.soft) });
  app.x = x;
  app.y = 0;
  const inner = W - 48;
  const bar = kassaTopbar(app, inner);
  const brand = frame('Brand', { layout: 'HORIZONTAL', align: 'CENTER', gap: 12, hugCross: true }, bar);
  brand.primaryAxisSizingMode = 'AUTO';
  await picture('images/logo.png', 110, 110 * (342 / 888), brand, { name: 'Logo' });
  text('Касса', { font: 'head', size: 35 }, brand);
  const live = frame('Live', { layout: 'HORIZONTAL', align: 'CENTER', gap: 8, hugCross: true }, brand);
  live.primaryAxisSizingMode = 'AUTO';
  const dot = figma.createEllipse();
  dot.resize(10, 10);
  dot.fills = [solid(COLORS.ok)];
  live.appendChild(dot);
  text('Онлайн: обновляется само', { size: 13 }, live);
  const user = frame('User', { layout: 'HORIZONTAL', align: 'CENTER', gap: 12, hugCross: true }, bar);
  user.primaryAxisSizingMode = 'AUTO';
  text('Ильдар', { font: 'bodyMed', size: 15 }, user);
  pill('кассир', { h: 24, padX: 10, size: 12, font: 'body' }, user);
  pill('Выйти', { h: 40, padX: 16, size: 14, font: 'body', outline: true }, user);

  const stats = frame('Stats', { layout: 'HORIZONTAL', gap: 12, w: inner, hugCross: true }, app);
  stats.primaryAxisSizingMode = 'FIXED';
  [['Выручка сегодня', price(1019000)], ['Продаж сегодня', '3'], ['Новые заказы с сайта', '2'], ['Заканчиваются (≤ 2 шт.)', '1']].forEach(([label, value]) => {
    const s = frame(`Stat / ${label}`, { layout: 'VERTICAL', gap: 4, w: (inner - 36) / 4, pad: [14, 18], radius: 20, fill: HERO_GRADIENT() }, stats);
    text(label, { size: 12 }, s);
    text(value, { font: 'head', size: 35 }, s);
  });

  const tabs = frame('Tabs', { layout: 'HORIZONTAL', gap: 8, w: inner, hugCross: true, pad: [10, 0] }, app);
  tabs.primaryAxisSizingMode = 'FIXED';
  ['🛒 Продажа', '📦 Заказы', '🎸 Товары', '✉️ Заявки', '📰 Подписчики', '👥 Сотрудники', '🔑 Мой пароль'].forEach((label, i) => {
    const t = pill(label.replace(/^\S+\s/, ''), { h: 48, padX: 18, size: 15, font: 'bodyMed', outline: i !== 0, bg: COLORS.dark, color: i === 0 ? COLORS.cream : COLORS.text }, tabs);
    if (i === 0) t.fills = [solid(COLORS.dark)];
  });

  const pos = frame('POS', { layout: 'HORIZONTAL', gap: 20, w: inner, hugCross: true }, app);
  pos.primaryAxisSizingMode = 'FIXED';
  const catW = inner - 380 - 20;
  const catalog = frame('Catalog', { layout: 'VERTICAL', gap: 12, w: catW }, pos);
  const search = input(catalog, null, 'Найти гитару по названию…', { w: catW });
  search.layoutAlign = 'STRETCH';
  const hint = frame('Hint', { layout: 'HORIZONTAL', w: catW, pad: [10, 16], fill: solid(COLORS.white, 0.45), radius: 12, hugCross: true }, catalog);
  hint.primaryAxisSizingMode = 'FIXED';
  text('Нажмите на гитару, чтобы добавить её в чек. Нажмите ещё раз — количество увеличится.', { size: 13 }, hint);

  const tileW = (catW - 12 * 4) / 5;
  const row1 = frame('Tiles', { layout: 'HORIZONTAL', gap: 12, w: catW, hugCross: true }, catalog);
  row1.primaryAxisSizingMode = 'FIXED';
  const row2 = frame('Tiles', { layout: 'HORIZONTAL', gap: 12, w: catW, hugCross: true }, catalog);
  row2.primaryAxisSizingMode = 'FIXED';
  for (const [i, p] of PRODUCTS.entries()) {
    const tile = frame(`Tile / ${p.name}`, { layout: 'VERTICAL', gap: 6, w: tileW, pad: [10, 10, 14, 10], radius: 20, fill: solid(COLORS.white, 0.7), stroke: i === 1 ? COLORS.text : null }, i < 5 ? row1 : row2);
    const media = frame('Photo', { w: tileW - 20, h: (tileW - 20) * 0.75, radius: 14, fill: HERO_GRADIENT(), clip: true }, tile);
    await picture(`images/${p.slug}.png`, tileW - 20, (tileW - 20) * 0.75, media, { x: 0, y: 0 });
    text(p.name, { font: 'head', size: 23 }, tile);
    text(price(p.price), { font: 'bodyMed', size: 15 }, tile);
    const [label, color] = p.stock <= 2 ? [`На складе: ${p.stock} шт.`, COLORS.warn] : [`На складе: ${p.stock} шт.`, COLORS.text];
    text(label, { size: 12, color }, tile);
  }

  const receiptW = 380;
  const receipt = frame('Receipt', { layout: 'VERTICAL', gap: 14, w: receiptW, pad: 20, radius: 24, fill: solid('#FFF9F0'), effects: [shadow(12, 30, COLORS.dark, 0.12)] }, pos);
  text('Чек', { font: 'head', size: 35 }, receipt);
  [[PRODUCTS[1], 2], [PRODUCTS[5], 1]].forEach(([p, qty]) => {
    const line = frame(`Line / ${p.name}`, { layout: 'VERTICAL', gap: 6, w: receiptW - 40, pad: [10, 12], radius: 14, fill: solid(COLORS.soft) }, receipt);
    const top = frame('Top', { layout: 'HORIZONTAL', justify: 'SPACE_BETWEEN', w: receiptW - 64, hugCross: true }, line);
    top.primaryAxisSizingMode = 'FIXED';
    text(p.name, { font: 'bodyMed', size: 15 }, top);
    text(price(p.price * qty), { font: 'bodyMed', size: 15 }, top);
    const ctrl = frame('Controls', { layout: 'HORIZONTAL', align: 'CENTER', gap: 6, hugCross: true }, line);
    ctrl.primaryAxisSizingMode = 'AUTO';
    ['−', String(qty), '+'].forEach((label, i) => {
      if (i === 1) {
        text(label, { font: 'bodyMed', size: 15 }, ctrl);
        return;
      }
      const b = frame('Round', { layout: 'HORIZONTAL', justify: 'CENTER', align: 'CENTER', hug: false, w: 40, h: 40, radius: 20, stroke: COLORS.text }, ctrl);
      text(label, { size: 17 }, b);
    });
    text(`× ${price(p.price)}`, { size: 14 }, ctrl);
  });
  const total = frame('Total', { layout: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: 'CENTER', w: receiptW - 40, pad: [10, 0, 0, 0], hugCross: true }, receipt);
  total.primaryAxisSizingMode = 'FIXED';
  text('Итого', { font: 'head', size: 26 }, total);
  text(price(1019000), { font: 'head', size: 35 }, total);
  text('Способ оплаты', { font: 'bodyMed', size: 14 }, receipt);
  const pay = frame('Payment', { layout: 'HORIZONTAL', gap: 8, w: receiptW - 40, hugCross: true }, receipt);
  pay.primaryAxisSizingMode = 'FIXED';
  const cash = pill('Наличные', { w: (receiptW - 48) / 2, h: 48, size: 15, font: 'bodyMed', color: COLORS.cream }, pay);
  cash.fills = [solid(COLORS.dark)];
  cash.cornerRadius = 14;
  const card = pill('Карта', { w: (receiptW - 48) / 2, h: 48, size: 15, font: 'bodyMed', outline: true }, pay);
  card.cornerRadius = 14;
  input(receipt, 'Получено от покупателя, ₸', '1 020 000', { w: receiptW - 40, value: true });
  text('Сдача: 1 000 ₸', { font: 'bodyMed', size: 18, color: COLORS.ok }, receipt);
  const sell = pill('Пробить 1 019 000 ₸', { w: receiptW - 40, h: 60, size: 29, color: COLORS.cream }, receipt);
  sell.fills = [solid(COLORS.dark)];
  return app;
}

async function kassaLogin(x) {
  const screen = frame('Касса — Вход', { layout: 'VERTICAL', justify: 'CENTER', align: 'CENTER', w: 1440, h: 900, hug: false, fill: HERO_GRADIENT() });
  screen.x = x;
  screen.y = 0;
  const W = 420;
  const box = frame('Login box', { layout: 'VERTICAL', gap: 16, w: W, pad: 32, radius: 28, fill: solid(COLORS.soft), effects: [shadow(24, 60, COLORS.dark, 0.25)] }, screen);
  await picture('images/logo.png', 140, 140 * (342 / 888), box, { name: 'Logo' });
  text('Касса', { font: 'head', size: 56 }, box);
  text('Вход для сотрудников магазина', { size: 15 }, box);
  const inp = (label, value) => {
    const f = frame(`Field / ${label}`, { layout: 'VERTICAL', gap: 6, w: W - 64 }, box);
    text(label, { font: 'bodyMed', size: 14 }, f);
    const i = frame('Input', { layout: 'HORIZONTAL', align: 'CENTER', hug: false, w: W - 64, h: 48, pad: [0, 18], radius: 14, stroke: COLORS.text, fill: solid(COLORS.white, 0.8) }, f);
    text(value, { size: 15 }, i);
  };
  inp('Логин', 'kassir1');
  inp('Пароль', '••••••••••');
  checkbox(box, 'Запомнить на этом компьютере (12 часов)', true);
  const btn = pill('Войти', { w: W - 64, h: 60, size: 29, color: COLORS.text }, box);
  btn.layoutAlign = 'STRETCH';
  text('Пароли хранятся в базе только в виде bcrypt-хеша. Забыли пароль — обратитесь к администратору.', { size: 12, w: W - 64, opacity: 0.8 }, box);
  return screen;
}

async function kassaProductModal(x) {
  const screen = frame('Касса — Новая гитара', { layout: 'VERTICAL', justify: 'CENTER', align: 'CENTER', w: 1440, h: 900, hug: false, fill: solid(COLORS.dark, 0.6) });
  screen.x = x;
  screen.y = 0;
  const W = 980;
  const modal = frame('Modal', { layout: 'VERTICAL', gap: 16, w: W, pad: 24, radius: 28, fill: solid(COLORS.soft) }, screen);
  const head = frame('Head', { layout: 'HORIZONTAL', justify: 'SPACE_BETWEEN', align: 'CENTER', w: W - 48, hugCross: true }, modal);
  head.primaryAxisSizingMode = 'FIXED';
  text('Новая гитара', { font: 'head', size: 38 }, head);
  const close = frame('Close', { layout: 'HORIZONTAL', justify: 'CENTER', align: 'CENTER', hug: false, w: 44, h: 44, radius: 22, stroke: COLORS.text }, head);
  icon(ICONS.close, 20, close);

  const grid = frame('Grid', { layout: 'HORIZONTAL', gap: 24, w: W - 48, hugCross: true }, modal);
  grid.primaryAxisSizingMode = 'FIXED';
  const fieldsW = (W - 48 - 24) * 0.58;
  const previewW = W - 48 - 24 - fieldsW;
  const fields = frame('Fields', { layout: 'VERTICAL', gap: 16, w: fieldsW }, grid);
  const plain = (label, value, h = 48) => {
    const f = frame(`Field / ${label}`, { layout: 'VERTICAL', gap: 6, w: fieldsW }, fields);
    text(label, { font: 'bodyMed', size: 14 }, f);
    const i = frame('Input', { layout: 'HORIZONTAL', align: h > 48 ? 'MIN' : 'CENTER', hug: false, w: fieldsW, h, pad: [h > 48 ? 12 : 0, 18], radius: 14, stroke: COLORS.text, fill: solid(COLORS.white, 0.8) }, f);
    text(value, { size: 15 }, i);
    return f;
  };
  plain('1. Название модели', 'American Vintage II');
  const typeF = frame('Field / Тип', { layout: 'VERTICAL', gap: 6, w: fieldsW }, fields);
  text('2. Тип', { font: 'bodyMed', size: 14 }, typeF);
  const types = frame('Types', { layout: 'HORIZONTAL', gap: 8, w: fieldsW, hugCross: true }, typeF);
  types.primaryAxisSizingMode = 'FIXED';
  const g = pill('🎸 Электрогитара', { w: (fieldsW - 8) / 2, h: 48, size: 15, font: 'bodyMed', color: COLORS.cream }, types);
  g.fills = [solid(COLORS.dark)];
  g.cornerRadius = 14;
  pill('🎸 Бас-гитара', { w: (fieldsW - 8) / 2, h: 48, size: 15, font: 'bodyMed', outline: true }, types).cornerRadius = 14;
  const row = frame('Row', { layout: 'HORIZONTAL', gap: 16, w: fieldsW, hugCross: true }, fields);
  row.primaryAxisSizingMode = 'FIXED';
  const priceF = frame('Field / Цена', { layout: 'VERTICAL', gap: 6, w: (fieldsW - 16) / 2 }, row);
  text('3. Цена, ₸', { font: 'bodyMed', size: 14 }, priceF);
  const pi = frame('Input', { layout: 'HORIZONTAL', align: 'CENTER', hug: false, w: (fieldsW - 16) / 2, h: 48, pad: [0, 18], radius: 14, stroke: COLORS.text, fill: solid(COLORS.white, 0.8) }, priceF);
  text('520 000', { font: 'bodyMed', size: 20 }, pi);
  const stockF = frame('Field / Склад', { layout: 'VERTICAL', gap: 6, w: (fieldsW - 16) / 2 }, row);
  text('4. Сколько на складе', { font: 'bodyMed', size: 14 }, stockF);
  const stepper = frame('Stepper', { layout: 'HORIZONTAL', align: 'CENTER', gap: 6, hugCross: true }, stockF);
  stepper.primaryAxisSizingMode = 'AUTO';
  ['−', '3', '+'].forEach((label, i) => {
    const b = frame(i === 1 ? 'Value' : 'Round', { layout: 'HORIZONTAL', justify: 'CENTER', align: 'CENTER', hug: false, w: i === 1 ? 72 : 48, h: 48, radius: i === 1 ? 14 : 24, stroke: COLORS.text, fill: i === 1 ? solid(COLORS.white, 0.8) : null }, stepper);
    text(label, { size: 18, font: 'bodyMed' }, b);
  });
  plain('5. Короткое описание', 'Винтажный звук 1961 года', 72);
  const photoF = frame('Field / Фото', { layout: 'VERTICAL', gap: 8, w: fieldsW }, fields);
  text('6. Фото', { font: 'bodyMed', size: 14 }, photoF);
  const gallery = frame('Gallery', { layout: 'HORIZONTAL', gap: 8, w: fieldsW, hugCross: true }, photoF);
  gallery.primaryAxisSizingMode = 'FIXED';
  const thumb = (fieldsW - 40) / 6;
  for (const [i, p] of PRODUCTS.entries()) {
    const t = frame('Thumb', { w: thumb, h: thumb, radius: 14, fill: HERO_GRADIENT(), clip: true, stroke: i === 2 ? COLORS.dark : null, strokeWeight: 3 }, gallery);
    await picture(`images/${p.slug}.png`, thumb - 8, thumb - 8, t, { x: 4, y: 4 });
  }
  pill('📷 Загрузить своё фото', { h: 40, padX: 16, size: 14, font: 'body', outline: true }, photoF);

  const preview = frame('Preview', { layout: 'VERTICAL', gap: 8, w: previewW }, grid);
  text('Так гитара будет выглядеть на сайте:', { font: 'bodyMed', size: 14, w: previewW }, preview);
  await productCard(preview, { slug: 'jazzmaster', name: 'American Vintage II', text: 'Винтажный звук 1961 года', price: 520000, stock: 3 }, previewW);

  const foot = frame('Footer', { layout: 'HORIZONTAL', justify: 'MAX', gap: 10, w: W - 48, hugCross: true }, modal);
  foot.primaryAxisSizingMode = 'FIXED';
  pill('Отмена', { h: 48, padX: 24, size: 24, outline: true }, foot);
  const save = pill('Сохранить', { h: 48, padX: 24, size: 24, color: COLORS.cream }, foot);
  save.fills = [solid(COLORS.dark)];
  return screen;
}

/* ---------- Стили (цвета и шрифты) ---------- */
function styleSheet(x) {
  const sheet = frame('Стили — цвета и шрифты', { layout: 'VERTICAL', gap: 24, w: 900, pad: 48, fill: solid(COLORS.white) });
  sheet.x = x;
  sheet.y = 0;
  text('Fender · дизайн-система', { font: 'head', size: 56 }, sheet);
  const swatches = frame('Colors', { layout: 'VERTICAL', gap: 12, w: 804 }, sheet);
  let existing = new Set();
  try {
    existing = new Set(figma.getLocalPaintStyles().map((style) => style.name));
  } catch (error) {
    /* в новых версиях API список стилей доступен только асинхронно — не страшно */
  }
  const entries = Object.entries(COLORS);
  for (let i = 0; i < entries.length; i += 5) {
    const row = frame('Row', { layout: 'HORIZONTAL', gap: 12, w: 804, hugCross: true }, swatches);
    row.primaryAxisSizingMode = 'FIXED';
    entries.slice(i, i + 5).forEach(([name, hex]) => {
      const s = frame(`Color / ${name}`, { layout: 'VERTICAL', gap: 6, w: 151 }, row);
      const chip = figma.createRectangle();
      chip.resize(151, 72);
      chip.cornerRadius = 14;
      chip.fills = [solid(hex)];
      chip.strokes = [solid('#000000', 0.08)];
      s.appendChild(chip);
      text(name, { font: 'bodyMed', size: 13 }, s);
      text(hex, { size: 12 }, s);
      // локальный стиль цвета, чтобы использовать в макетах
      const styleName = `Fender/${name}`;
      if (figma.createPaintStyle && !existing.has(styleName)) {
        const style = figma.createPaintStyle();
        style.name = styleName;
        style.paints = [solid(hex)];
      }
    });
  }
  const grad = figma.createRectangle();
  grad.name = 'Gradient / hero';
  grad.resize(804, 80);
  grad.cornerRadius = 20;
  grad.fills = [HERO_GRADIENT()];
  swatches.appendChild(grad);
  text('Градиент первого экрана: linear-gradient(122deg, #D7B07D 33%, #F8C57D 85%)', { size: 13 }, swatches);

  text('Bebas Neue — заголовки, кнопки, цены', { font: 'head', size: 40 }, sheet);
  text('Oswald Medium — заголовки на кириллице («Итого», «Касса»)', { font: 'head', size: 32 }, sheet);
  text('IBM Plex Mono — основной текст, поля форм, подписи. 16 / 14 / 13 px, межстрочный 150%.', { size: 16, w: 804 }, sheet);
  const buttons = frame('Buttons', { layout: 'HORIZONTAL', gap: 12, align: 'CENTER', hugCross: true }, sheet);
  buttons.primaryAxisSizingMode = 'AUTO';
  pill('Buy now', { h: 52 }, buttons);
  pill('Contact', { h: 44, padX: 24, size: 24, outline: true }, buttons);
  pill('Products', { h: 52, size: 26, color: COLORS.pillText }, buttons);
  return sheet;
}

/* ==========================================================================
   Запуск
   ========================================================================== */
async function main() {
  await loadFonts();
  const page = figma.createPage();
  page.name = 'Fender — дизайн сайта';
  if (typeof figma.setCurrentPageAsync === 'function') await figma.setCurrentPageAsync(page);
  else figma.currentPage = page;

  const frames = [];
  let x = 0;
  const place = (node) => {
    page.appendChild(node);
    node.x = x;
    node.y = 0;
    x += node.width + 200;
    frames.push(node);
  };

  place(await homeDesktop(0));
  place(await homeMobile(0));
  place(await cartModal(0));
  place(await kassaLogin(0));
  place(await kassaPos(0));
  place(await kassaProductModal(0));
  place(styleSheet(0));

  figma.viewport.scrollAndZoomIntoView(frames);
  const note = imagesFailed || /ВАШ-ЛОГИН/.test(SITE_URL)
    ? ' Картинки не загрузились: укажите SITE_URL (адрес сайта на GitHub Pages) и запустите снова.'
    : '';
  const message = `Готово: создано ${frames.length} макетов на странице «${page.name}».${note}`;
  log(message);
  if (figma.notify) figma.notify(message, { timeout: 8000 });
}

main()
  .then(() => figma.closePlugin())
  .catch((error) => figma.closePlugin(`Ошибка: ${error.message}`));
