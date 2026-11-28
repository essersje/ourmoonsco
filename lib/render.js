// Renders print-ready PNG files: the Three Moons print and the moon reading card.
const fs = require('fs');
const path = require('path');
const { Resvg } = require('@resvg/resvg-js');
const C = require('../assets/js/catalog.js');
const moons = require('./moons.js');

const ASSETS = path.join(__dirname, 'print-assets');
const FONT_FILES = fs.readdirSync(ASSETS).filter((f) => f.endsWith('.ttf')).map((f) => path.join(ASSETS, f));
let MOON_URI = null;
const moonUri = () => MOON_URI || (MOON_URI = 'data:image/png;base64,' + fs.readFileSync(path.join(ASSETS, 'moon-print.png')).toString('base64'));

const THEMES = {
  midnight: { bg: '#141B2D', gold: '#D9BE86', text: '#F3EBDD', muted: '#B9B2A3', earth: 0.16 },
  ivory: { bg: '#F5EEE2', gold: '#7A5B24', text: '#141B2D', muted: '#5B6070', earth: 0.22 },
  dusk: { bg: '#3B2F4A', gold: '#E2C9A0', text: '#F3EBDD', muted: '#CFC3D6', earth: 0.18 }
};
const DPI = 200;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Rough text width estimate (in em) so long names and wording shrink to fit instead of overflowing.
const fit = (text, size, maxW, emPerChar) => Math.min(size, maxW / Math.max(1, String(text).length * emPerChar));

function moonGroup(id, m, x, y, d, earth) {
  const s = d / 100, rot = m.south ? 'rotate(180 50 50)' : '';
  return `<g transform="translate(${x} ${y}) scale(${s})">
<defs><filter id="${id}b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.9"/></filter>
<mask id="${id}m" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><path d="${m.d}" fill="#fff" filter="url(#${id}b)"/></mask></defs>
<image href="${moonUri()}" x="4" y="4" width="92" height="92" opacity="${earth}" transform="${rot}"/>
<g mask="url(#${id}m)"><image href="${moonUri()}" x="4" y="4" width="92" height="92" transform="${rot}"/></g></g>`;
}

/* The print, laid out like the website preview, in a W×H pixel space. */
function printSVG(order) {
  const sel = C.normalise(order);
  const z = C.sizes[sel.size];
  const W = Math.round(z.w * 10 / 25.4 * DPI), H = Math.round(z.h * 10 / 25.4 * DPI);
  const th = THEMES[order.theme] || THEMES.midnight;
  const f = order.fields;
  const b = moons.build(f);
  // Canvas wraps around its frame, so keep everything well inside the edges.
  const inset = sel.format === 'canvas' ? 0.16 : 0.08;
  const cw = W * (1 - 2 * inset);
  const u = cw / 100; // 1% of the content width
  const names = (b.n1 + ' & ' + b.n2).toUpperCase();
  const namesSize = fit(names, 3.6 * u, cw, 0.95);
  const words = moons.first(f.words, 'Two moons. Then ours.');
  const wordsSize = fit(words, 6 * u, cw * 0.95, 0.42);
  const colW = [26, 38, 26].map((p) => p * u), gap = 5 * u;
  const rowW = colW[0] + colW[1] + colW[2] + 2 * gap;
  const lab = 2.6 * u, sub = 2.5 * u;
  // vertical stack: names, gap, moons + labels, gap, words, gap, place
  const moonRowH = colW[1] + lab * 2.2 + sub * 3.4;
  const blockGap = 7 * u;
  const total = namesSize + blockGap + moonRowH + blockGap + wordsSize * 1.2 + blockGap * 0.8 + sub;
  let y = (H - total) / 2;
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="${th.bg}"/>`;
  out += `<text x="${W / 2}" y="${y + namesSize}" text-anchor="middle" font-family="Cormorant Garamond" font-weight="500" font-size="${namesSize}" letter-spacing="${namesSize * 0.3}" fill="${th.gold}">${esc(names)}</text>`;
  y += namesSize + blockGap;
  let x = (W - rowW) / 2;
  const baseline = y + colW[1]; // moons sit on a shared bottom line
  b.cols.forEach((c, i) => {
    const d = colW[i], cx = x + d / 2;
    out += moonGroup('m' + i, c.m, x, baseline - d, d, th.earth);
    const label = c.label.toUpperCase();
    const ls = fit(label, lab, colW[i] * 1.05, 0.78);
    let ty = baseline + lab * 2;
    out += `<text x="${cx}" y="${ty}" text-anchor="middle" font-family="Jost" font-size="${ls}" letter-spacing="${ls * 0.16}" fill="${th.gold}">${esc(label)}</text>`;
    String(c.sub).split('\n').forEach((line) => {
      ty += sub * 1.45;
      out += `<text x="${cx}" y="${ty}" text-anchor="middle" font-family="Jost" font-size="${fit(line, sub, colW[i] * 1.1, 0.55)}" fill="${th.muted}">${esc(line)}</text>`;
    });
    x += d + gap;
  });
  y += moonRowH + blockGap;
  out += `<text x="${W / 2}" y="${y + wordsSize}" text-anchor="middle" font-family="Cormorant Garamond" font-style="italic" font-weight="500" font-size="${wordsSize}" fill="${th.text}">${esc(words)}</text>`;
  y += wordsSize * 1.2 + blockGap * 0.8;
  const place = String(b.city).toUpperCase();
  out += `<text x="${W / 2}" y="${y + sub}" text-anchor="middle" font-family="Jost" font-size="${sub}" letter-spacing="${sub * 0.2}" fill="${th.muted}">${esc(place)}</text>`;
  return { svg: out + '</svg>', width: W, height: H };
}

/* The moon reading card: 5 × 7 in, portrait, cream, wrapped text. */
function cardSVG(order) {
  const W = Math.round(5 * DPI), H = Math.round(7 * DPI), pad = 0.09 * W;
  const f = order.fields, b = moons.build(f), secs = moons.reading(f, b);
  const maxW = W - 2 * pad;
  let body = 0.026 * W;
  // shrink until all sections fit on the card
  for (let tries = 0; tries < 12; tries++) {
    const lines = layout(secs, body, maxW);
    const h = 0.11 * W + lines.length * body * 1.32;
    if (h < H - 2 * pad - 0.08 * W) break;
    body *= 0.94;
  }
  const lines = layout(secs, body, maxW);
  let y = pad + 0.045 * W;
  let out = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#F7F2EA"/>`;
  out += `<text x="${pad}" y="${y}" font-family="Cormorant Garamond" font-weight="500" font-size="${0.06 * W}" fill="#141B2D">Your relationship moon reading</text>`;
  y += 0.035 * W;
  out += `<text x="${pad}" y="${y + 0.02 * W}" font-family="Jost" font-size="${0.019 * W}" letter-spacing="${0.003 * W}" fill="#7A5B24">${esc((b.n1 + ' & ' + b.n2).toUpperCase())}</text>`;
  y += 0.07 * W;
  lines.forEach((l) => {
    if (l.gap) { y += body * 0.5; return; }
    y += body * 1.32;
    out += l.head
      ? `<text x="${pad}" y="${y}" font-family="Jost" font-weight="500" font-size="${body * 0.68}" letter-spacing="${body * 0.12}" fill="#7A5B24">${esc(l.text)}</text>`
      : `<text x="${pad}" y="${y}" font-family="Cormorant Garamond" font-weight="500" font-size="${body}" fill="#2A2F3D">${esc(l.text)}</text>`;
  });
  out += `<text x="${W / 2}" y="${H - pad * 0.7}" text-anchor="middle" font-family="Cormorant Garamond" font-style="italic" font-weight="500" font-size="${body * 1.2}" fill="#141B2D">Two moons. Then yours.</text>`;
  return { svg: out + '</svg>', width: W, height: H };
}
function layout(secs, body, maxW) {
  const perLine = Math.max(10, Math.floor(maxW / (body * 0.43)));
  const lines = [];
  secs.forEach((s, i) => {
    if (i) lines.push({ gap: true });
    lines.push({ head: true, text: s.h.toUpperCase() });
    let cur = '';
    s.p.split(' ').forEach((w) => {
      if ((cur + ' ' + w).trim().length > perLine) { lines.push({ text: cur }); cur = w; } else cur = (cur + ' ' + w).trim();
    });
    if (cur) lines.push({ text: cur });
  });
  return lines;
}

function toPNG({ svg, width }) {
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: width }, font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: 'Jost' } });
  return r.render().asPng();
}

module.exports = { printSVG, cardSVG, toPNG, renderPrint: (o) => toPNG(printSVG(o)), renderCard: (o) => toPNG(cardSVG(o)) };
