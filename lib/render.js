// Renders the print-ready PNG file of the Three Moons print.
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

/* The print file: the exact drawing the customer saw on the website (assets/js/builder.js printSVG),
   at print resolution, with the high-resolution moon photo. */
function printSVG(order) {
  const sel = C.normalise(order);
  const z = C.sizes[sel.size];
  const W = Math.round(z.w * 10 / 25.4 * DPI), H = Math.round(z.h * 10 / 25.4 * DPI);
  const b = moons.build(order.fields);
  const svg = moons.printSVG(b, {
    width: W, height: H, theme: order.theme, words: order.fields.words,
    // canvas wraps around its frame, so keep everything well inside the edges
    inset: sel.format === 'canvas' ? 0.16 : 0.08,
    tex: moonUri(), idp: 'p', revealed: true, miles: !!order.miles
  });
  return { svg, width: W, height: H };
}

/* The artwork at a chosen pixel width (for the PDF cover and email images). */
function artPNG(order, width, ratio) {
  const W = width, H = Math.round(width * (ratio || 1.25));
  const svg = moons.printSVG(moons.build(order.fields), { width: W, height: H, theme: order.theme, words: order.fields.words, inset: 0.08, tex: moonUri(), idp: 'a', revealed: true, miles: !!order.miles });
  return toPNG({ svg, width: W }, W);
}

function toPNG({ svg, width }, outWidth) {
  const r = new Resvg(svg, { fitTo: { mode: 'width', value: outWidth || width }, font: { fontFiles: FONT_FILES, loadSystemFonts: false, defaultFontFamily: 'Jost' } });
  return r.render().asPng();
}

module.exports = { printSVG, artPNG, toPNG, moonGroup, THEMES, renderPrint: (o) => toPNG(printSVG(o)) };
