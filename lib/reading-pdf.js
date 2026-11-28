// The relationship moon reading as a designed, printable PDF (US Letter, 3 pages).
// Page 1: a cover in the customer's own design and colours. Pages 2–3: the full reading,
// on a light paper background so it prints well at home.
const path = require('path');
const PDFDocument = require('pdfkit');
const { Resvg } = require('@resvg/resvg-js');
const { moonGroup, THEMES } = require('./render.js');
const moons = require('./moons.js');

const FONT_DIR = path.join(__dirname, 'pdf-assets');
const FONTS = {
  serif: path.join(FONT_DIR, 'cormorant-garamond-500-normal.ttf'),
  italic: path.join(FONT_DIR, 'cormorant-garamond-500-italic.ttf'),
  sans: path.join(FONT_DIR, 'jost-400-normal.ttf'),
  sansMed: path.join(FONT_DIR, 'jost-500-normal.ttf')
};
const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const W = 612, H = 792, M = 66, CW = W - 2 * M; // US Letter in points
const PAPER = '#FBF8F2', INK = '#141B2D', BODY = '#2C3140', GOLD = '#8A6A2E', MUTED = '#6E7280', RULE = '#E3D8C5';

const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const signOf = (i) => (i == null || !SIGNS[i] ? '' : SIGNS[i]);
// The website reading invites people to add a birth time; after purchase that line is no longer useful.
const tidy = (p) => String(p || '').replace(/\s*Add a birth time to be sure\./g, '');

function rng(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function moonPNG(m, earth, px) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100">${moonGroup('m', m, 0, 0, 100, earth)}</svg>`;
  return new Resvg(svg, { fitTo: { mode: 'width', value: px }, background: 'rgba(0,0,0,0)' }).render().asPng();
}
// Each moon is rendered and embedded once per document, then reused on every page.
function moonImage(doc, m, earth, px) {
  doc._omMoons = doc._omMoons || {};
  const key = [m.idx, m.pct, m.south, m.d.length, earth, px].join(':') + m.d.slice(0, 40);
  return doc._omMoons[key] || (doc._omMoons[key] = doc.openImage(moonPNG(m, earth, px)));
}
const isLight = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 160; };

/* Small drawing helpers. With dry = true they only measure, so a page can be fitted before drawing. */
function painter(doc) {
  const P = { dry: false };
  P.text = (str, x, y, o = {}) => {
    doc.font(FONTS[o.font || 'serif']).fontSize(o.size || 12);
    const opts = { width: o.width || CW, align: o.align || 'left', lineGap: o.lineGap || 0, characterSpacing: o.spacing || 0, lineBreak: o.wrap !== false };
    const h = doc.heightOfString(str, opts);
    if (!P.dry) doc.fillColor(o.color || BODY).fillOpacity(o.opacity == null ? 1 : o.opacity).text(str, x, y, opts).fillOpacity(1);
    return h;
  };
  P.fitSize = (str, font, size, width, spacing = 0) => {
    doc.font(FONTS[font]);
    while (size > 8) { doc.fontSize(size); if (doc.widthOfString(str, { characterSpacing: spacing }) <= width) break; size -= 1; }
    return size;
  };
  P.rule = (x1, y, x2, color = RULE, wdt = 0.6) => { if (!P.dry) doc.moveTo(x1, y).lineTo(x2, y).lineWidth(wdt).strokeColor(color).stroke(); };
  return P;
}
function stars(doc, x, y, w, h, n, color, seed, avoid) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const sx = x + r() * w, sy = y + r() * h, size = 0.25 + r() * r() * 1.1;
    if (avoid && avoid(sx, sy)) continue;
    doc.circle(sx, sy, size).fillOpacity(0.18 + r() * 0.5).fill(color);
  }
  doc.fillOpacity(1);
}
// A moon inside a small night-sky medallion in the customer's colours.
function medallion(doc, m, th, cx, cy, d) {
  doc.circle(cx, cy, d * 0.62).fill(th.bg);
  doc.circle(cx, cy, d * 0.62).lineWidth(0.6).strokeColor(th.gold).strokeOpacity(0.5).stroke().strokeOpacity(1);
  doc.image(moonImage(doc, m, th.earth, 360), cx - d / 2, cy - d / 2, { width: d });
}

function cover(doc, P, order, b, th) {
  const f = order.fields, cx = W / 2;
  doc.rect(0, 0, W, H).fill(th.bg);
  stars(doc, 30, 30, W - 60, H - 60, 120, th.gold, b.n1 + b.n2, (x, y) => x > 70 && x < W - 70 && [[56, 100], [118, 210], [245, 485], [512, 612], [H - 122, H - 62]].some(([a, z]) => y > a && y < z));
  doc.rect(24, 24, W - 48, H - 48).lineWidth(0.6).strokeColor(th.gold).strokeOpacity(0.45).stroke().strokeOpacity(1);

  P.text('OUR MOONS', M, 70, { font: 'sansMed', size: 9, spacing: 4.5, color: th.gold, align: 'center' });
  P.rule(cx - 18, 90, cx + 18, th.gold, 0.6);
  P.text('A RELATIONSHIP MOON READING', M, 132, { font: 'sans', size: 8.5, spacing: 3, color: th.muted, align: 'center' });
  const names = b.n1 + ' & ' + b.n2;
  const ns = P.fitSize(names, 'serif', 46, CW);
  P.text(names, M, 150, { size: ns, color: th.text, align: 'center', wrap: false });
  const statLine = moons.statsLine(moons.stats(b, !!order.miles)).join('  ·  ').toUpperCase();
  if (statLine) P.text(statLine, M, 150 + ns * 1.12 + 6, { font: 'sans', size: 7.5, spacing: 2, color: th.gold, align: 'center', wrap: false });

  // The three moons, as on their print: smaller moons either side, the night they met in the middle.
  const ds = [112, 160, 112], gap = 30, rowW = ds[0] + ds[1] + ds[2] + 2 * gap, base = 420;
  let x = (W - rowW) / 2;
  b.cols.forEach((c, i) => {
    const d = ds[i];
    doc.image(moonImage(doc, c.m, th.earth, i === 1 ? 640 : 460), x, base - d, { width: d });
    const colW = d + 34, lx = x + d / 2 - colW / 2;
    const label = c.label.toUpperCase(), ls = P.fitSize(label, 'sansMed', 8.5, colW, 1.8);
    P.text(label, lx, base + 18, { font: 'sansMed', size: ls, spacing: 1.8, color: th.gold, align: 'center', width: colW, wrap: false });
    String(c.sub).split('\n').forEach((line, j) => {
      P.text(line, lx, base + 34 + j * 13, { font: 'sans', size: P.fitSize(line, 'sans', 9, colW), color: th.muted, align: 'center', width: colW, wrap: false });
    });
    x += d + gap;
  });

  const words = moons.first(f.words, 'Two moons. Then ours.');
  const wh = P.text(words, M + 20, 530, { font: 'italic', size: 26, color: th.text, align: 'center', width: CW - 40, lineGap: 2 });
  P.text(String(b.city).toUpperCase(), M, 530 + wh + 16, { font: 'sans', size: 8.5, spacing: 3, color: th.muted, align: 'center' });

  P.text('Made for ' + names, M, H - 104, { font: 'italic', size: 14, color: th.muted, align: 'center' });
  P.text('OURMOONSCO.COM', M, H - 76, { font: 'sans', size: 7.5, spacing: 2.5, color: th.gold, align: 'center' });
}

function frame(doc, P, th, b, n) {
  doc.rect(0, 0, W, H).fill(PAPER);
  doc.rect(0, 0, W, 9).fill(isLight(th.bg) ? th.gold : th.bg);
  P.rule(M, H - 50, W - M);
  P.text('OUR MOONS  ·  ' + (b.n1 + ' & ' + b.n2).toUpperCase(), M, H - 40, { font: 'sans', size: 7, spacing: 2, color: MUTED, wrap: false, width: CW - 40 });
  P.text(String(n), W - M - 40, H - 40, { font: 'sans', size: 7.5, color: MUTED, align: 'right', width: 40 });
}
const kicker = (P, text, y, align) => P.text(text, M, y, { font: 'sansMed', size: 8, spacing: 3, color: GOLD, align: align || 'left' });

function facts(P, rows, x, y, w, s) {
  rows.forEach(([k, v]) => {
    P.rule(x, y, x + w);
    P.text(k.toUpperCase(), x, y + 8 * s, { font: 'sansMed', size: 7 * s, spacing: 1.6, color: GOLD, width: w * 0.4, wrap: false });
    P.text(v, x + w * 0.38, y + 5 * s, { size: 12.5 * s, color: INK, width: w * 0.62, align: 'right', wrap: false });
    y += 25 * s;
  });
  P.rule(x, y, x + w);
  return y;
}
function section(P, head, body, y, s, o = {}) {
  y += kicker(P, head.toUpperCase(), y, o.align) + 8 * s;
  return y + P.text(tidy(body), o.x || M, y, { size: 13 * s, lineGap: 3.2 * s, color: BODY, width: o.width || CW, align: o.align || 'left' });
}

function pageMoons(doc, P, b, secs, th, s) {
  const [A, , B] = b.cols;
  let y = 58;
  y += kicker(P, 'I  ·  YOUR MOONS', y) + 6;
  y += P.text('Two moons, two hearts', M, y, { size: 34 * s, color: INK }) + 24 * s;
  const colW = (CW - 40) / 2, top = y;
  let end = y;
  [[A, secs[0], b.n1], [B, secs[1], b.n2]].forEach(([c, sec, name], i) => {
    const x = M + i * (colW + 40), d = 66 * s;
    let cy = top;
    if (!P.dry) medallion(doc, c.m, th, x + d * 0.62, cy + d * 0.62, d);
    const tx = x + d * 1.24 + 14;
    const nameSize = P.fitSize(name, 'serif', 24 * s, colW - (tx - x));
    P.text(name, tx, cy + d * 0.62 - 22 * s, { size: nameSize, color: INK, width: colW - (tx - x), wrap: false });
    P.text(cap(c.m.name), tx, cy + d * 0.62 + 6 * s, { font: 'sans', size: 9.5 * s, color: MUTED, width: colW - (tx - x), wrap: false });
    cy += d * 1.24 + 18 * s;
    const born = [c.m.date, c.m.place].filter(Boolean).join(', ');
    cy = facts(P, [['Moon in', signOf(c.m.moonSign)], ['Sun in', signOf(c.m.sunSign)], ['Moon lit', c.m.pct + '%'], ['Born', born]].filter((r) => r[1]), x, cy, colW, s);
    cy += 16 * s;
    cy += P.text(tidy(sec.p), x, cy, { size: 12.5 * s, lineGap: 3 * s, color: BODY, width: colW });
    end = Math.max(end, cy);
  });
  y = end + 26 * s;
  P.rule(M, y, W - M, GOLD, 0.5);
  y += 22 * s;
  y = section(P, secs[2].h, secs[2].p, y, s) + 20 * s;
  y = section(P, secs[3].h, secs[3].p, y, s);
  return y;
}

function pageNight(doc, P, b, secs, th, s) {
  const met = b.cols[1].m;
  let y = 58;
  y += kicker(P, 'II  ·  THE NIGHT YOU MET', y) + 6;
  y += P.text('The night it began', M, y, { size: 34 * s, color: INK }) + 22 * s;
  // Night-sky panel in their print colours, with the moon of the night they met.
  const ph = 262 * s, d = 150 * s;
  if (!P.dry) {
    doc.roundedRect(M, y, CW, ph, 6).fill(th.bg);
    doc.save().roundedRect(M, y, CW, ph, 6).clip();
    stars(doc, M, y, CW, ph, 70, th.gold, b.n1 + 'night' + b.n2, (sx, sy) => Math.hypot(sx - W / 2, sy - (y + 24 * s + d / 2)) < d * 0.7);
    doc.restore();
    doc.image(moonImage(doc, met, th.earth, 640), W / 2 - d / 2, y + 24 * s, { width: d });
  }
  const capY = y + 24 * s + d + 18 * s;
  P.text((cap(met.name) + '  ·  ' + met.pct + '% lit').toUpperCase(), M, capY, { font: 'sansMed', size: 8 * s, spacing: 2.4, color: th.gold, align: 'center', wrap: false });
  const line = [met.date, met.place, signOf(met.moonSign) && 'Moon in ' + signOf(met.moonSign)].filter(Boolean).join('  ·  ');
  P.text(line, M, capY + 16 * s, { font: 'sans', size: 9.5 * s, color: th.muted, align: 'center', wrap: false });
  y += ph + 28 * s;

  y += P.text(tidy(secs[4].p), M, y, { size: 13.5 * s, lineGap: 3.4 * s, color: BODY }) + 30 * s;

  // Closing thought, set as a quote and anchored to the foot of the page, with their three moons beneath.
  const closing = (y0) => {
    let cy = y0;
    P.rule(W / 2 - 18, cy, W / 2 + 18, GOLD, 0.6);
    cy += 18 * s;
    cy += kicker(P, secs[5].h.toUpperCase(), cy, 'center') + 12 * s;
    cy += P.text(tidy(secs[5].p), M + 30, cy, { font: 'italic', size: 21 * s, lineGap: 2, color: INK, align: 'center', width: CW - 60 }) + 30 * s;
    const d = 24, gap = 22;
    if (!P.dry) b.cols.forEach((c, i) => medallion(doc, c.m, th, W / 2 + (i - 1) * (d * 1.24 + gap), cy + d * 0.62, d));
    cy += d * 1.24 + 18;
    cy += P.text('Calculated from the real sky: the phase and position of the Moon for each date, time and place you gave us.', M + 40, cy, { font: 'sans', size: 7.5, color: MUTED, align: 'center', width: CW - 80, lineGap: 1.5 });
    return cy;
  };
  const wasDry = P.dry;
  P.dry = true; const blockH = closing(0); P.dry = wasDry;
  return closing(Math.max(y, H - 72 - blockH));
}

/* Fit a page by shrinking its type a little until it ends above the footer. */
function fitted(P, fn, limit) {
  let s = 1;
  P.dry = true;
  while (s > 0.72 && fn(s) > limit) s -= 0.03;
  P.dry = false;
  return fn(s);
}

/* order: as returned by lib/order.js orderFromSession (needs .fields and .theme). Resolves to a PDF Buffer. */
function renderReadingPDF(order) {
  const f = order.fields, b = moons.build(f), secs = moons.reading(f, b);
  const th = THEMES[order.theme] || THEMES.midnight;
  const names = b.n1 + ' & ' + b.n2;
  const doc = new PDFDocument({ size: 'LETTER', margin: 0, autoFirstPage: false, font: FONTS.sans, info: { Title: 'Our moon reading: ' + names, Author: 'Our Moons', Subject: 'A relationship moon reading', Creator: 'ourmoonsco.com' } });
  const chunks = [];
  const done = new Promise((resolve, reject) => { doc.on('data', (c) => chunks.push(c)); doc.on('end', () => resolve(Buffer.concat(chunks))); doc.on('error', reject); });
  const P = painter(doc);
  const limit = H - 66;

  doc.addPage(); cover(doc, P, order, b, th);
  doc.addPage(); frame(doc, P, th, b, 2); fitted(P, (s) => pageMoons(doc, P, b, secs, th, s), limit);
  doc.addPage(); frame(doc, P, th, b, 3); fitted(P, (s) => pageNight(doc, P, b, secs, th, s), limit);
  doc.end();
  return done;
}

module.exports = { renderReadingPDF };
