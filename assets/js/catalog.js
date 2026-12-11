/* Our Moons — the product catalog. One file used by the website AND by checkout
   (api/checkout.js), so the price a customer sees is always the price they pay.
   All amounts are in US cents. Edit, commit, and Vercel redeploys.
   Prices are set so every option keeps at least a 50% margin after Gelato product + shipping and
   Stripe fees (check /api/admin). Upgrade prices (`add`) can be one number or one per size.

   Every option mirrors a Gelato product option (papers, canvas depths, frame colours, sizes).
   `gelato` fields hold the Gelato attribute values; scripts/sync-gelato.mjs fills in and checks
   the exact productUids from your Gelato account. Options marked confirm: true still need checking. */
(function (root) {
  'use strict';
  var C = {
    currency: 'usd',
    freeShippingThreshold: 9900,
    shipping: 995,
    formats: {
      framed: { name: 'Framed print', short: 'Framed', blurb: 'Ready to hang, in a sustainably sourced wooden frame.', sizes: { s: 10900, m: 14500, l: 19500 }, popular: true, gelato: { catalog: 'framed-posters' } },
      poster: { name: 'Poster', short: 'Poster', blurb: 'Printed on heavyweight matte paper, ready for your own frame.', sizes: { s: 3900, m: 4500, l: 5900 }, gelato: { catalog: 'posters' } },
      canvas: { name: 'Canvas', short: 'Canvas', blurb: 'Gallery-wrapped canvas on an FSC-certified wooden frame.', sizes: { s: 9500, m: 10900, l: 14900 }, gelato: { catalog: 'canvas' } }
    },
    sizes: {
      s: { name: 'Small', cm: '30 × 40 cm', inch: '12 × 16 in', w: 30, h: 40, note: 'A bedside wall or shelf', gelato: '300x400-mm-12x16-inch' },
      m: { name: 'Medium', cm: '40 × 50 cm', inch: '16 × 20 in', w: 40, h: 50, note: 'Our pick for most walls', gelato: '400x500-mm-16x20-inch' },
      l: { name: 'Large', cm: '50 × 70 cm', inch: '20 × 28 in', w: 50, h: 70, note: 'A statement piece above a bed or sofa', gelato: '500x700-mm-20x28-inch' }
    },
    frames: {
      natural: { name: 'Natural wood', color: '#C9A877', edge: '#B08D5C', gelato: 'natural-wood', confirm: true },
      black: { name: 'Black', color: '#1F1F1F', edge: '#0E0E0E', gelato: 'black', confirm: true },
      white: { name: 'White', color: '#F4F1EA', edge: '#DCD6CA', gelato: 'white', confirm: true },
      dark: { name: 'Dark wood', color: '#6B4A33', edge: '#523726', gelato: 'dark-wood', confirm: true }
    },
    papers: {
      premium: { name: 'Premium matte', blurb: '200 gsm matte paper with rich, deep colour and no glare.', add: 0, gelato: '200-gsm-80lb-uncoated' },
      museum: { name: 'Museum-quality matte', blurb: 'Archival 250 gsm fine art paper with a soft, velvety texture. Made to last generations.', add: { s: 1000, m: 1500, l: 2000 },
        // Holiday upgrade price (each still keeps a 50%+ margin). Remove or change `until` to end it.
        holiday: { until: '2026-12-25T05:00:00Z', label: 'Holiday price', framed: { s: 500, m: 1000, l: 1500 }, poster: { s: 0, m: 0, l: 0 } }, gelato: '250-gsm-100lb-uncoated-offwhite-archival' }
    },
    depths: {
      slim: { name: 'Slim', blurb: 'About 2 cm deep, sits neatly against the wall.', add: 0, gelato: 'slim' },
      thick: { name: 'Thick', blurb: '4 cm deep, a bold gallery edge.', add: { s: 1500, m: 1500, l: 3500 }, gelato: 'thick' }
    },
    /* Express shipping, US only. Prices come from Gelato's US quotes (/api/admin?token=…&shipping=json, Dec 2026):
       each one covers Gelato's extra express cost (vs standard) at a 50%+ margin, so every order stays above 50%.
       null = not offered: posters already arrive in 4–6 days by standard US shipping.
       `days` / `standardDays` are calendar days from order to door (printing included), exactly as Gelato quotes them
       for US addresses; checkout, the review step and the shipping page show them. */
    shipsTo: ['US'],   // We ship to the United States only (printed and shipped in the US by Gelato).
    express: {
      countries: ['US'],
      name: 'Express shipping',
      price: { framed: { s: 3295, m: 3295, l: 7495 }, canvas: { s: 3795, m: 3795, l: 3795 }, poster: null },
      days: { framed: [6, 7], canvas: [4, 5] },
      standardDays: { framed: [7, 11], canvas: [6, 12], poster: [4, 6] }
    },
    reading: { name: 'Your moon reading (PDF)', blurb: 'A beautifully designed PDF of your full relationship moon reading, ready to print or give. Our gift to you with every print, ready the moment you order.' },
    themes: { midnight: 'Midnight', ivory: 'Ivory', dusk: 'Dusk' }
  };

  /* Normalise a selection, filling in sensible defaults for the chosen format. */
  C.normalise = function (sel) {
    sel = sel || {};
    var f = C.formats[sel.format] ? sel.format : 'framed';
    return {
      format: f,
      size: C.sizes[sel.size] ? sel.size : 'm',
      frame: f === 'framed' ? (C.frames[sel.frame] ? sel.frame : 'natural') : null,
      paper: f !== 'canvas' ? (C.papers[sel.paper] ? sel.paper : 'premium') : null,
      depth: f === 'canvas' ? (C.depths[sel.depth] ? sel.depth : 'slim') : null
    };
  };
  /* Upgrade price of a paper or depth option for a size (add is a number or { s, m, l }). */
  C.regularAdd = function (opt, size) { var a = opt && opt.add; return typeof a === 'number' ? a : (a && a[size]) || 0; };
  C.holidayOn = function (opt, now) { var h = opt && opt.holiday; return !!(h && (now || Date.now()) < Date.parse(h.until)); };
  C.addFor = function (opt, size, format, now) {
    var h = opt && opt.holiday;
    if (format && C.holidayOn(opt, now) && h[format] && h[format][size] != null) return h[format][size];
    return C.regularAdd(opt, size);
  };
  /* Price of the print alone, in cents. */
  C.printPrice = function (sel) {
    var s = C.normalise(sel);
    return C.formats[s.format].sizes[s.size] + (s.paper ? C.addFor(C.papers[s.paper], s.size, s.format) : 0) + (s.depth ? C.addFor(C.depths[s.depth], s.size, s.format) : 0);
  };
  C.subtotal = function (sel) { return C.printPrice(sel); };
  C.shippingFor = function (subtotal) { return subtotal >= C.freeShippingThreshold ? 0 : C.shipping; };
  /* Express shipping price for this print (cents), or null when Express isn't offered for it. */
  C.expressPrice = function (sel) {
    var s = C.normalise(sel), p = C.express && C.express.price[s.format];
    return p && p[s.size] != null ? p[s.size] : null;
  };
  C.fromPrice = function (format) { var z = C.formats[format].sizes; return Math.min(z.s, z.m, z.l); };
  /* A human description of the print, used on the page and in Stripe. */
  C.describe = function (sel) {
    var s = C.normalise(sel), z = C.sizes[s.size], parts = [C.formats[s.format].name, z.cm + ' (' + z.inch + ')'];
    if (s.frame) parts.push(C.frames[s.frame].name + ' frame');
    if (s.paper) parts.push(C.papers[s.paper].name + ' paper');
    if (s.depth) parts.push(C.depths[s.depth].name + ' depth');
    return parts.join(', ');
  };
  C.money = function (cents) { var v = cents / 100; return '$' + (v % 1 ? v.toFixed(2) : String(v)); };

  if (typeof module !== 'undefined' && module.exports) module.exports = C; else root.OM_CATALOG = C;
})(typeof window !== 'undefined' ? window : this);
