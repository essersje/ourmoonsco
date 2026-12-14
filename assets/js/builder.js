/* Our Moons — moon maths, print preview, moon reading, gallery and checkout. */
(function () {
  'use strict';
  var cfg = window.OM_CONFIG || {};
  var TEX = '/assets/img/moon.webp';
  // Which landing page this is: who the gift is for, and where to send people back to.
  var body = (typeof document !== 'undefined' && document.body) || null;
  var PARTNER = (body && body.dataset && body.dataset.partner) || 'Him';
  var PAGE = (body && body.dataset && body.dataset.page) || '/';

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function first(v, f) { return String(v || '').trim() || f; }
  function norm(x) { return String(x || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim(); }

  /* ---------- cities: name, region, IANA time zone, latitude ---------- */
  var IDX = null;
  function cities() {
    if (!IDX && window.OM_CITIES) IDX = window.OM_CITIES.map(function (r) { return { n: norm(r[0]), r: norm(r[1]), name: r[0], region: r[1], tz: r[2], lat: r[3], lng: r[4] }; });
    return IDX;
  }
  function findCity(q) {
    var idx = cities(), parts = String(q || '').split(','), name = norm(parts[0]), rest = norm(parts.slice(1).join(','));
    if (!idx || !name) return null;
    var hits = idx.filter(function (c) { return c.n === name; });
    if (!hits.length) return null;
    if (rest) for (var i = 0; i < hits.length; i++) if (hits[i].r.indexOf(rest) !== -1 || rest.indexOf(hits[i].r) !== -1) return hits[i];
    return hits[0];
  }
  function suggest(q) {
    var idx = cities(), name = norm(String(q || '').split(',')[0]), out = [];
    if (!idx || name.length < 2) return out;
    for (var i = 0; i < idx.length && out.length < 8; i++) if (idx[i].n.indexOf(name) === 0) out.push(idx[i].name + ', ' + idx[i].region);
    return out;
  }
  function hint(q) {
    var c = findCity(q);
    if (c) return { text: c.name + ', ' + c.region + ' · ' + (c.lat < 0 ? 'southern' : 'northern') + ' hemisphere', cls: 'ok' };
    if (!String(q || '').trim()) return { text: 'Add a city so the moon matches its sky.', cls: '' };
    return { text: "We couldn't find that city. Pick the nearest bigger city from the list.", cls: 'warn' };
  }

  /* ---------- time: a wall-clock time in a given IANA zone -> instant ---------- */
  function zoned(y, mo, d, h, mi, tz) {
    var fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    function off(ms) { var p = {}; fmt.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = +x.value; }); return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - ms; }
    var wall = Date.UTC(y, mo - 1, d, h, mi), t = wall - off(wall);
    return new Date(wall - off(t));
  }

  /* ---------- the moon, from Astronomy Engine (checked against NASA JPL data) ---------- */
  function moon(iso, hhmm, place) {
    var unknownTime = !hhmm;
    var p = String(iso || '').split('-').map(Number), tm = String(hhmm || '12:00').split(':').map(Number);
    var y = p[0] || 2020, mo = p[1] || 1, d = p[2] || 1, h = isNaN(tm[0]) ? 12 : tm[0], mi = tm[1] || 0;
    var c = findCity(place);
    function at(hh, mm) { try { return c ? zoned(y, mo, d, hh, mm, c.tz) : new Date(y, mo - 1, d, hh, mm); } catch (e) { return new Date(y, mo - 1, d, hh, mm); } }
    var t = at(h, mi), south = c ? c.lat < 0 : false, A = window.Astronomy;
    var k = A.Illumination('Moon', t).phase_fraction, waxing = A.MoonPhase(t) < 180;
    var litRight = waxing !== south, rx = (46 * Math.abs(2 * k - 1)).toFixed(2);
    var term = k < 0.5 ? (litRight ? 0 : 1) : (litRight ? 1 : 0);
    var path = 'M50,4 A46,46 0 0 ' + (litRight ? 1 : 0) + ' 50,96 A' + rx + ',46 0 0 ' + term + ' 50,4 Z';
    var idx, name;
    if (k < 0.03) { idx = 0; name = 'new moon'; }
    else if (k > 0.97) { idx = 4; name = 'full moon'; }
    else if (Math.abs(k - 0.5) < 0.05) { idx = waxing ? 2 : 6; name = waxing ? 'first quarter moon' : 'last quarter moon'; }
    else { idx = waxing ? (k < 0.5 ? 1 : 3) : (k > 0.5 ? 5 : 7); name = (waxing ? 'waxing ' : 'waning ') + (k < 0.5 ? 'crescent' : 'gibbous moon'); }
    var moonLon = A.EclipticGeoMoon(t).lon, sunLon = A.SunPosition(t).elon, cusp = null;
    if (unknownTime) {
      var s0 = Math.floor(A.EclipticGeoMoon(at(0, 0)).lon / 30) % 12, s1 = Math.floor(A.EclipticGeoMoon(at(23, 59)).lon / 30) % 12;
      if (s0 !== s1) cusp = [s0, s1];
    }
    return {
      d: path, name: name, idx: idx, south: south, pct: Math.round(k * 100),
      date: new Date(Date.UTC(y, mo - 1, d)).toLocaleDateString('en-CA', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
      place: c ? c.name : String(place || '').split(',')[0].trim(),
      moonSign: Math.floor(moonLon / 30) % 12, sunSign: Math.floor(sunLon / 30) % 12, cusp: cusp,
      lat: c ? c.lat : null, lng: c && c.lng != null ? c.lng : null, tz: c ? c.tz : null, iso: y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0')
    };
  }
  function build(o) {
    var A = moon(o.a, o.ta, o.pa), B = moon(o.b, o.tb, o.pb), C = moon(o.c, o.t || '21:00', o.city);
    return {
      A: A, B: B, C: C, n1: first(o.n1, 'You'), n2: first(o.n2, PARTNER), city: first(C.place, 'Where you met'),
      cols: [
        { m: A, w: '27%', label: first(o.n1, 'You'), sub: A.date + (A.place ? '\n' + A.place : '') },
        { m: C, w: '38%', label: 'The night we met', sub: C.date },
        { m: B, w: '27%', label: first(o.n2, PARTNER), sub: B.date + (B.place ? '\n' + B.place : '') }
      ]
    };
  }

  /* ---------- their numbers: how far apart they were born, and how many full moons before they met ---------- */
  var SYNODIC = 29.530588853;
  function stats(b, miles) {
    var out = {};
    var A = b.A, B = b.B, C = b.C;
    if (A.lat != null && A.lng != null && B.lat != null && B.lng != null) {
      var r = Math.PI / 180, dLat = (B.lat - A.lat) * r, dLng = (B.lng - A.lng) * r;
      var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(A.lat * r) * Math.cos(B.lat * r) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
      out.km = Math.round(6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
      out.dist = miles ? Math.round(out.km * 0.621371) : out.km;
      out.unit = miles ? 'miles' : 'km';
      out.same = out.km < 40;
    }
    var day = function (iso) { var p = String(iso || '').split('-').map(Number); return p[0] ? Date.UTC(p[0], p[1] - 1, p[2]) : NaN; };
    var later = Math.max(day(A.iso), day(B.iso)), met = day(C.iso);
    if (!isNaN(later) && !isNaN(met) && met > later) out.moons = Math.floor((met - later) / 864e5 / SYNODIC);
    return out;
  }
  function statsLine(st) {
    var parts = [];
    if (st.km != null) parts.push(st.same ? 'Born in the same city' : 'Born ' + st.dist.toLocaleString('en-US') + ' ' + st.unit + ' apart');
    if (st.moons) parts.push(st.moons.toLocaleString('en-US') + ' full moons before you met');
    return parts;
  }
  function usesMiles() { try { var l = (navigator.languages && navigator.languages[0]) || navigator.language || ''; return /-(US|GB|LR|MM)\b/i.test(l); } catch (e) { return false; } }

  /* ---------- rendering ---------- */
  var THEMES = {
    midnight: { name: 'Midnight', swatch: '#1E2A4A', frame: '#EAE2D3', bg: '#141B2D', border: '#2A3452', gold: '#D9BE86', text: '#F3EBDD', muted: '#B9B2A3', earth: 0.16 },
    ivory: { name: 'Ivory', swatch: '#F3EBDD', frame: '#3A332B', bg: '#F5EEE2', border: '#E0D5C3', gold: '#7A5B24', text: '#141B2D', muted: '#5B6070', earth: 0.3 },
    dusk: { name: 'Dusk', swatch: '#3B2F4A', frame: '#EAE2D3', bg: '#3B2F4A', border: '#4E4060', gold: '#E2C9A0', text: '#F3EBDD', muted: '#CFC3D6', earth: 0.18 }
  };
  function moonSVG(m, id, earth, hidden) {
    if (hidden) return '<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="none" stroke="currentColor" stroke-opacity=".6" stroke-width=".8" stroke-dasharray="3 4"/></svg>';
    var rot = m.south ? 'rotate(180 50 50)' : 'rotate(0 50 50)';
    return '<svg viewBox="0 0 100 100" role="img" aria-label="' + esc(m.name) + '">' +
      '<defs><filter id="' + id + 'b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.2"/></filter>' +
      '<mask id="' + id + 'm" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><path d="' + m.d + '" fill="#fff" filter="url(#' + id + 'b)"/></mask></defs>' +
      '<image href="' + TEX + '" x="4" y="4" width="92" height="92" opacity="' + earth + '" transform="' + rot + '"/>' +
      '<g mask="url(#' + id + 'm)"><image href="' + TEX + '" x="4" y="4" width="92" height="92" transform="' + rot + '"/></g></svg>';
  }
  function renderPrint(el, data, theme, words, revealed, idp, ratio) {
    var th = THEMES[theme] || THEMES.midnight;
    var frame = el.closest('.frame');
    if (frame) frame.style.background = th.frame;
    var r = ratio || 1.25, W = 1000, H = Math.round(W * r);
    el.classList.add('print-svg');
    el.style.background = (PRINT_THEMES[theme] || PRINT_THEMES.midnight).bg; el.style.borderColor = th.border;
    el.innerHTML = printSVG(data, { width: W, height: H, theme: theme, words: words, revealed: revealed, idp: idp, miles: usesMiles() });
  }

  /* ---------- the print, as one SVG: the same drawing on the website, in emails and in the print file ---------- */
  var PRINT_THEMES = {
    midnight: { bg: '#121A2C', glow: '#22304F', star: '#F3EBDD', gold: '#D9BE86', text: '#F3EBDD', muted: '#B9B2A3', earth: 0.16, line: '#D9BE86', dark: true },
    ivory: { bg: '#F4ECDF', shadow: '#6F6858', glow: '#FBF7EF', star: '#7A5B24', gold: '#7A5B24', text: '#141B2D', muted: '#5B6070', earth: 0.22, line: '#7A5B24', dark: false },
    dusk: { bg: '#36294A', glow: '#4B3B63', star: '#F3EBDD', gold: '#E2C9A0', text: '#F3EBDD', muted: '#CFC3D6', earth: 0.18, line: '#E2C9A0', dark: true }
  };
  function seeded(str) {
    var h = 2166136261;
    String(str).split('').forEach(function (c) { h = Math.imul(h ^ c.charCodeAt(0), 16777619); });
    return function () { h += 0x6D2B79F5; var t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  // Rough width estimate (em per character) so long names and words shrink to fit, identically everywhere.
  function fitSize(text, size, maxW, emPerChar) { return Math.min(size, maxW / Math.max(1, String(text).length * emPerChar)); }
  function coord(v, pos, neg) { return v == null ? '' : Math.abs(v).toFixed(1) + '° ' + (v >= 0 ? pos : neg); }
  /* opts: { width, height, theme, words, inset, tex, idp, revealed, miles, serif, sans } → SVG string */
  function printSVG(data, opts) {
    var W = opts.width, H = opts.height, th = PRINT_THEMES[opts.theme] || PRINT_THEMES.midnight;
    var idp = opts.idp || 'p', tex = opts.tex || TEX, revealed = opts.revealed !== false;
    var SERIF = opts.serif || 'Cormorant Garamond', SANS = opts.sans || 'Jost';
    var inset = opts.inset || 0.08, side = W * inset, cw = W - 2 * side, u = cw / 100, k = W / 1000;
    var rnd = seeded([data.n1, data.n2, data.A.iso, data.B.iso, data.C.iso].join('|'));
    var out = [], fg = [], boxes = [];
    var text = function (x, y, str, size, o) {
      o = o || {};
      var em = o.em || (o.serif ? 0.46 : 0.56) + (o.spacing || 0), tw = String(str).length * em * size, pad = size * 0.35;
      var x0 = (o.anchor === 'start' ? x : x - tw / 2) - pad;
      boxes.push([x0, y - size * 1.05 - pad * 0.5, x0 + tw + 2 * pad, y + size * 0.35 + pad * 0.5]);
      fg.push('<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" text-anchor="' + (o.anchor || 'middle') + '" font-family="' + (o.serif ? SERIF : SANS) + '"' +
        (o.italic ? ' font-style="italic"' : '') + ' font-weight="' + (o.weight || (o.serif ? 500 : 400)) + '" font-size="' + size.toFixed(2) + '"' +
        (o.spacing ? ' letter-spacing="' + (size * o.spacing).toFixed(2) + '"' : '') + ' fill="' + (o.color || th.text) + '"' + (o.opacity ? ' fill-opacity="' + o.opacity + '"' : '') + '>' + esc(str) + '</text>');
    };

    /* sky: deep gradient, a faint band of the Milky Way, stars, and a soft vignette */
    out.push('<defs>' +
      '<radialGradient id="' + idp + 'sky" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="' + th.glow + '"/><stop offset="1" stop-color="' + th.bg + '"/></radialGradient>' +
      '<radialGradient id="' + idp + 'band" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="' + th.star + '" stop-opacity="' + (th.dark ? 0.09 : 0.06) + '"/><stop offset="0.55" stop-color="' + th.star + '" stop-opacity="' + (th.dark ? 0.035 : 0.025) + '"/><stop offset="1" stop-color="' + th.star + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + idp + 'vig" cx="50%" cy="45%" r="75%"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="' + (th.dark ? 0.35 : 0.05) + '"/></radialGradient>' +
      '<radialGradient id="' + idp + 'halo" cx="50%" cy="50%" r="50%"><stop offset="0.68" stop-color="' + th.gold + '" stop-opacity="' + (th.dark ? 0.12 : 0.08) + '"/><stop offset="1" stop-color="' + th.gold + '" stop-opacity="0"/></radialGradient>' +
      '</defs>');
    out.push('<rect width="' + W + '" height="' + H + '" fill="url(#' + idp + 'sky)"/>');
    var bandAngle = -28 + rnd() * 10;
    out.push('<ellipse cx="' + (W * 0.5) + '" cy="' + (H * 0.47) + '" rx="' + (W * 0.95) + '" ry="' + (H * 0.13) + '" fill="url(#' + idp + 'band)" transform="rotate(' + bandAngle.toFixed(1) + ' ' + (W * 0.5) + ' ' + (H * 0.47) + ')"/>');
    var drawSky = function () {
    var clear = function (px, py, m) { for (var q = 0; q < boxes.length; q++) { var bx = boxes[q]; if (px > bx[0] - m && px < bx[2] + m && py > bx[1] - m && py < bx[3] + m) return false; } return true; };
    var nStars = Math.round(320 * (H / W) / 1.25), stars = '';
    var ca = Math.cos(bandAngle * Math.PI / 180), sa = Math.sin(bandAngle * Math.PI / 180);
    for (var i = 0; i < nStars; i++) {
      var sx, sy;
      if (i % 3 === 0) { // gather a third of the stars along the Milky Way
        var along = (rnd() - 0.5) * W * 1.8, across = (rnd() + rnd() + rnd() - 1.5) * H * 0.07;
        sx = W * 0.5 + along * ca - across * sa; sy = H * 0.47 + along * sa + across * ca;
      } else { sx = rnd() * W; sy = rnd() * H; }
      var r = (0.5 + Math.pow(rnd(), 3) * 1.9) * k * 1.15, op = (0.25 + rnd() * 0.6) * (th.dark ? 1 : 0.55);
      if (sx < 0 || sy < 0 || sx > W || sy > H || !clear(sx, sy, 0)) continue;
      stars += '<circle cx="' + sx.toFixed(1) + '" cy="' + sy.toFixed(1) + '" r="' + r.toFixed(2) + '" fill-opacity="' + op.toFixed(2) + '"/>';
    }
    out.push('<g fill="' + th.star + '">' + stars + '</g>');
    // a few brighter stars with a soft four-point sparkle
    var sparkles = '';
    for (var j = 0, tries = 0; j < 9 && tries < 60; tries++) {
      var bx = side * 0.6 + rnd() * (W - side * 1.2), by = side * 0.6 + rnd() * (H - side * 1.2), L = (5 + rnd() * 7) * k, w = 0.9 * k;
      if (!clear(bx, by, L * 1.5) || moonsAt.some(function (c) { return Math.hypot(bx - c[0], by - c[1]) < c[2] * 0.62; })) continue;
      j++;
      sparkles += '<g transform="translate(' + bx.toFixed(1) + ' ' + by.toFixed(1) + ')" fill-opacity="' + (0.5 + rnd() * 0.4).toFixed(2) + '"><path d="M0 ' + (-L) + ' L' + w + ' ' + (-w) + ' L' + L + ' 0 L' + w + ' ' + w + ' L0 ' + L + ' L' + (-w) + ' ' + w + ' L' + (-L) + ' 0 L' + (-w) + ' ' + (-w) + ' Z"/><circle r="' + (1.4 * k).toFixed(2) + '"/></g>';
    }
    out.push('<g fill="' + th.star + '">' + sparkles + '</g>');
    out.push('<rect width="' + W + '" height="' + H + '" fill="url(#' + idp + 'vig)"/>');
    };
    var moonsAt = [];

    /* a fine double border, kept inside the visible face (canvas wraps around its frame) */
    var b1 = side - (opts.inset > 0.1 ? 0.03 : 0.035) * W, b2 = b1 + 0.008 * W;
    fg.push('<g fill="none" stroke="' + th.line + '" stroke-opacity="' + (th.dark ? 0.45 : 0.5) + '">' +
      '<rect x="' + b1 + '" y="' + b1 + '" width="' + (W - 2 * b1) + '" height="' + (H - 2 * b1) + '" stroke-width="' + (1.2 * k).toFixed(2) + '"/>' +
      '<rect x="' + b2 + '" y="' + b2 + '" width="' + (W - 2 * b2) + '" height="' + (H - 2 * b2) + '" stroke-width="' + (0.6 * k).toFixed(2) + '"/></g>');

    /* layout: measure each block, then share out the spare height between the gaps */
    var names = (data.n1 + ' & ' + data.n2).toUpperCase();
    var nS = fitSize(names, 3.6 * u, cw * 0.9, 0.95);
    var words = first(opts.words, 'Two moons. Then ours.');
    var wS = fitSize(words, 6.2 * u, cw * 0.92, 0.42);
    var colW = [26, 38, 26].map(function (p) { return p * u; }), colGap = 5 * u, rowW = colW[0] + colW[1] + colW[2] + 2 * colGap;
    var lab = 2.5 * u, sub = 2.3 * u;
    var st = revealed ? stats(data, !!opts.miles) : {};
    var statItems = [];
    if (revealed) {
      if (st.km != null) statItems.push(st.same ? ['Same city', 'where you were both born'] : [st.dist.toLocaleString('en-US') + ' ' + st.unit, 'between where you were born']);
      if (st.moons) statItems.push([st.moons.toLocaleString('en-US') + ' full moons', 'before you met']);
      statItems.push(['One night', data.C.place ? 'in ' + data.C.place : 'that changed everything']);
    }
    var labelsH = lab * 1.6 + sub * 1.5 * 3 + sub;
    var blocks = [nS, 2.4 * u, colW[1] + labelsH, wS * 1.15, statItems.length ? 7.6 * u : 0, 2.2 * u];
    var gaps = [3.2 * u, 6 * u, 6.5 * u, 6 * u, 5.5 * u];
    var topY = b2 + 0.07 * W, botY = H - b2 - 0.06 * W, avail = botY - topY;
    var used = blocks.reduce(function (a, b) { return a + b; }, 0), gsum = gaps.reduce(function (a, b) { return a + b; }, 0);
    var scale = Math.max(0.6, Math.min(2.2, (avail - used) / gsum));
    var y = topY + Math.max(0, (avail - used - gsum * scale) / 2);
    var cx = W / 2;

    // names
    text(cx, y + nS * 0.8, names, nS, { serif: true, spacing: 0.3, color: th.gold });
    y += nS + gaps[0] * scale;
    // divider with a small star
    var dy = y + 1.2 * u, dl = 12 * u, s4 = 1.1 * u;
    fg.push('<g stroke="' + th.gold + '" stroke-opacity="0.6" stroke-width="' + (0.8 * k).toFixed(2) + '"><line x1="' + (cx - dl) + '" y1="' + dy + '" x2="' + (cx - 2.4 * u) + '" y2="' + dy + '"/><line x1="' + (cx + 2.4 * u) + '" y1="' + dy + '" x2="' + (cx + dl) + '" y2="' + dy + '"/></g>' +
      '<path fill="' + th.gold + '" d="M' + cx + ' ' + (dy - s4) + ' L' + (cx + s4 * 0.28) + ' ' + (dy - s4 * 0.28) + ' L' + (cx + s4) + ' ' + dy + ' L' + (cx + s4 * 0.28) + ' ' + (dy + s4 * 0.28) + ' L' + cx + ' ' + (dy + s4) + ' L' + (cx - s4 * 0.28) + ' ' + (dy + s4 * 0.28) + ' L' + (cx - s4) + ' ' + dy + ' L' + (cx - s4 * 0.28) + ' ' + (dy - s4 * 0.28) + ' Z"/>');
    y += 2.4 * u + gaps[1] * scale;

    // the three moons on one baseline, joined by a faint orbit
    var baseline = y + colW[1], x = (W - rowW) / 2, centers = [];
    data.cols.forEach(function (c, ci) { var d = colW[ci]; centers.push([x + d / 2, baseline - d / 2, d]); x += d + colGap; });
    moonsAt = centers;
    fg.push('<path d="M' + centers[0][0] + ' ' + centers[0][1] + ' Q' + cx + ' ' + (centers[1][1] - colW[1] * 0.42) + ' ' + centers[2][0] + ' ' + centers[2][1] + '" fill="none" stroke="' + th.line + '" stroke-opacity="0.35" stroke-width="' + (0.9 * k).toFixed(2) + '" stroke-dasharray="' + (1 * k) + ' ' + (5 * k) + '" stroke-linecap="round"/>');
    data.cols.forEach(function (c, ci) {
      var d = colW[ci], mx = centers[ci][0], my = centers[ci][1], s = d / 100, m = c.m, id = idp + 'm' + ci;
      fg.push('<circle cx="' + mx + '" cy="' + my + '" r="' + (d * 0.66) + '" fill="url(#' + idp + 'halo)"/>');
      if (!revealed) {
        fg.push('<circle cx="' + mx + '" cy="' + my + '" r="' + (d * 0.46) + '" fill="' + th.bg + '" stroke="' + th.gold + '" stroke-opacity="0.6" stroke-width="' + (1 * k) + '" stroke-dasharray="' + (3 * k) + ' ' + (4 * k) + '"/>');
      } else {
        var rot = m.south ? 'rotate(180 50 50)' : '';
        fg.push('<g transform="translate(' + (mx - d / 2) + ' ' + (my - d / 2) + ') scale(' + s + ')">' +
          '<defs><filter id="' + id + 'b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="0.9"/></filter>' +
          '<mask id="' + id + 'k" maskUnits="userSpaceOnUse" x="0" y="0" width="100" height="100"><path d="' + m.d + '" fill="#fff" filter="url(#' + id + 'b)"/></mask></defs>' +
          '<circle cx="50" cy="50" r="45.6" fill="' + (th.shadow || th.bg) + '"/>' +
          '<image href="' + tex + '" x="4" y="4" width="92" height="92" opacity="' + th.earth + '" transform="' + rot + '"/>' +
          '<g mask="url(#' + id + 'k)"><image href="' + tex + '" x="4" y="4" width="92" height="92" transform="' + rot + '"/></g></g>');
      }
      var lines = [String(c.label).toUpperCase()];
      var ty = baseline + lab * 2.1;
      text(mx, ty, lines[0], fitSize(lines[0], lab, d * 1.15, 0.78), { spacing: 0.18, weight: 500, color: th.gold });
      ty += sub * 1.55;
      text(mx, ty, m.date, fitSize(m.date, sub, d * 1.2, 0.52), { color: th.muted });
      if (ci !== 1 && m.place) { ty += sub * 1.4; text(mx, ty, m.place, fitSize(m.place, sub, d * 1.2, 0.52), { color: th.muted }); }
      if (revealed) { ty += sub * 1.55; var ph = m.name.charAt(0).toUpperCase() + m.name.slice(1); text(mx, ty, ph, fitSize(ph, sub * 1.12, d * 1.2, 0.42), { serif: true, italic: true, color: th.text, opacity: 0.8 }); }
    });
    y += colW[1] + labelsH + gaps[2] * scale;

    // their words
    text(cx, y + wS * 0.85, words, wS, { serif: true, italic: true });
    y += wS * 1.15 + gaps[3] * scale;

    // their numbers
    if (statItems.length) {
      var colWidth = Math.min(30 * u, cw / statItems.length), sx0 = cx - colWidth * statItems.length / 2;
      statItems.forEach(function (it, si) {
        var mxs = sx0 + colWidth * (si + 0.5), big = fitSize(it[0], 4.1 * u, colWidth * 0.92, 0.48), cap = fitSize(it[1], 2.1 * u, colWidth * 0.92, 0.5);
        text(mxs, y + 4.1 * u * 0.82, it[0], big, { serif: true, color: th.gold });
        text(mxs, y + 4.1 * u + 2.9 * u, it[1], cap, { color: th.muted });
        if (si) fg.push('<line x1="' + (sx0 + colWidth * si) + '" y1="' + (y + 0.4 * u) + '" x2="' + (sx0 + colWidth * si) + '" y2="' + (y + 7.2 * u) + '" stroke="' + th.line + '" stroke-opacity="0.35" stroke-width="' + (0.8 * k).toFixed(2) + '"/>');
      });
      y += 7.6 * u + gaps[4] * scale;
    } else y += gaps[4] * scale;

    // where it happened, like a star chart
    var place = data.C.place ? String(data.C.place).toUpperCase() : '';
    var co = data.C.lat != null && data.C.lng != null ? coord(data.C.lat, 'N', 'S') + '  ·  ' + coord(data.C.lng, 'E', 'W') : '';
    var foot = [place, revealed ? co : ''].filter(Boolean).join('   ·   ');
    if (foot) text(cx, y + 2 * u, foot, fitSize(foot, 2.1 * u, cw * 0.9, 0.75), { spacing: 0.22, color: th.muted });

    drawSky();
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" preserveAspectRatio="xMidYMid meet">' + out.join('') + fg.join('') + '</svg>';
  }

  /* ---------- the relationship moon reading ---------- */
  var SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
  var ELEMENTS = ['fire', 'earth', 'air', 'water'];
  var MOON_IN = [
    'Feelings arrive fast and honest here. This moon needs passion, directness and a partner who can keep up.',
    'Love is slow, sensual and built to last. This moon needs steadiness, touch and the quiet comfort of routine.',
    'The heart speaks through words. This moon needs conversation, curiosity and someone who still makes it laugh.',
    'The moon is at home in Cancer, and so is love. This moon needs closeness, care and a place that feels safe.',
    'The heart is generous and warm. This moon needs to be adored out loud, and gives the same in return.',
    'Love shows up as care in the details. This moon needs thoughtfulness, calm and to feel useful to the people it loves.',
    'The heart seeks harmony. This moon needs fairness, beauty and a true partner rather than a project.',
    'Feelings run deep and private. This moon needs trust, loyalty and an all-in kind of love.',
    'The heart needs room to roam. This moon needs freedom, adventure and someone to explore the world with.',
    'Love is shown through commitment. This moon needs reliability, respect and a future worth building.',
    'The heart is a best friend first. This moon needs space to be itself and a love that feels like true friendship.',
    'The heart is tender and intuitive. This moon needs gentleness, romance and someone who understands without words.'
  ];
  var TRAIT = [
    'a natural dreamer, who sees what could be long before anyone else does',
    'hopeful and quietly brave, someone who keeps going on faith alone',
    'the one who acts, who makes the call, books the trip and says it first',
    'a careful heart that keeps polishing what it loves until it shines',
    'all heart and no hiding, someone who feels everything and lights up a room',
    'a natural giver, generous with time, wisdom and second chances',
    'brave enough to let go of what no longer fits, and to choose again',
    'an old soul, gentle and intuitive, who knows things before they are said'
  ];
  var ELEMENT_PAIR = {
    'fire+fire': 'Two fire moons: your feelings burn bright and fast, and life together is rarely dull.',
    'earth+earth': 'Two earth moons: you both show love by showing up, and together you build something solid.',
    'air+air': "Two air moons: you are each other's favourite conversation, and you understand how the other thinks.",
    'water+water': "Two water moons: you feel each other's moods before a word is said.",
    'air+fire': 'Fire and air: one of you sparks, the other fans the flame. You lift each other up.',
    'earth+water': 'Earth and water: one of you grounds, the other nourishes. Together you make things grow.',
    'earth+fire': 'Fire and earth: one of you leaps, the other steadies. When you meet in the middle, it lasts.',
    'fire+water': 'Fire and water: passion meets depth. It asks for patience, and it is never shallow.',
    'air+earth': 'Air and earth: ideas meet action. One of you dreams it, the other makes it real.',
    'air+water': 'Air and water: head meets heart. You teach each other to think and to feel.'
  };
  var MOON_ASPECT = {
    conjunction: 'Your moons share the same sign, one of the strongest bonds in relationship astrology. You need the same things, and you feel at home with each other.',
    neighbour: 'Your moons sit in neighbouring signs: two different temperaments side by side, each showing the other a new way to feel.',
    sextile: 'Your moons form a sextile, a friendly and easy link. Your emotional rhythms fit naturally, and kindness comes easily.',
    square: 'Your moons form a square: you need different things, and that friction keeps you growing. Couples with this link come to know each other deeply.',
    trine: 'Your moons form a trine, one of the most harmonious links two people can share. Being together feels natural.',
    quincunx: 'Your moons form a quincunx, an unusual angle that asks you to adjust to each other. It is the kind of bond that keeps surprising you.',
    opposition: 'Your moons sit opposite each other, the magnetic pull of opposites. Each of you holds what the other is missing.'
  };
  var ADVICE = {
    conjunction: "Your moons ask you to keep choosing each other's comfort, and to leave room for each other to change.",
    neighbour: 'Your moons ask you to stay curious about how the other one feels.',
    sextile: 'Your moons ask you to keep the friendship at the heart of it: small kindnesses, often.',
    square: 'Your moons ask for patience. When you need different things, say so, and meet in the middle.',
    trine: 'Your moons ask you not to take the ease for granted. Keep surprising each other.',
    quincunx: 'Your moons ask for curiosity: keep asking, keep listening.',
    opposition: 'Your moons ask you to keep learning from the ways you are different.'
  };
  var MET = [
    'A love that began at a new moon is a beginning in the purest sense: a blank sky, and everything still to be written.',
    'A love that began under a waxing crescent is a love that grows, small and certain at first and brighter every night.',
    'A love that began at the first quarter was a decision: a moment when two people chose to step forward.',
    'A love that began under a waxing gibbous was almost ready, as if everything had been building towards that night.',
    'A love that began under a full moon began in full light, with nothing hidden and everything felt at once.',
    'A love that began under a waning gibbous began with generosity: two people with something to give.',
    'A love that began at the last quarter was a turning point, the night an old chapter closed and a new one opened.',
    'A love that began under a waning crescent arrived quietly, right when you were both ready to rest in someone.'
  ];
  var MET_SIGN = [
    'With the moon in Aries, it started with a spark: bold, quick and impossible to ignore.',
    'With the moon in Taurus, it was built to last: steady, tender and loyal.',
    "With the moon in Gemini, it started with conversation, and you still haven't run out of things to say.",
    'With the moon in Cancer, it felt like coming home.',
    'With the moon in Leo, it was made to be celebrated: warm, playful and proud.',
    'With the moon in Virgo, love lives in the small things: the coffee made just right, the details remembered.',
    'With the moon in Libra, it is a partnership in the truest sense: balanced, beautiful and kind.',
    'With the moon in Scorpio, it runs deep: intense, private and all in.',
    "With the moon in Sagittarius, it is an adventure: two people who make each other's world bigger.",
    'With the moon in Capricorn, it is the long-game kind of love, the kind that builds a life.',
    'With the moon in Aquarius, you were friends first, and you are a little unlike anyone else.',
    'With the moon in Pisces, it is tender and a little magical, the kind of love that feels written in the stars.'
  ];
  function signAspect(i, j) { var df = Math.abs(i - j) % 12, d = Math.min(df, 12 - df); return ['conjunction', 'neighbour', 'sextile', 'square', 'trine', 'quincunx', 'opposition'][d]; }
  function art(w) { return /^[AEIOU]/.test(w) ? 'an ' : 'a '; }
  function reading(o, b) {
    var A = b.A, B = b.B, C = b.C, n1 = b.n1, n2 = b.n2;
    function person(m) {
      var p = art(SIGNS[m.sunSign]) + SIGNS[m.sunSign] + ' born' + (m.place ? ' in ' + m.place : '') + ' under ' + art(m.name) + m.name +
        ', with the Moon in ' + SIGNS[m.moonSign] + ': ' + TRAIT[m.idx] + '. ' + MOON_IN[m.moonSign];
      p = p.charAt(0).toUpperCase() + p.slice(1);
      if (m.cusp) p += ' (The Moon moved from ' + SIGNS[m.cusp[0]] + ' into ' + SIGNS[m.cusp[1]] + ' that day. Add a birth time to be sure.)';
      return p;
    }
    function sm(xn, xm, yn, ym) {
      var a = signAspect(xm.sunSign, ym.moonSign);
      if (a === 'conjunction') return xn + "'s Sun shares a sign with " + yn + "'s Moon, a classic sign of lasting partnership: " + xn + ' lights up exactly what ' + yn + ' needs.';
      if (a === 'trine' || a === 'sextile') return xn + "'s Sun is in harmony with " + yn + "'s Moon, so " + xn + ' naturally makes ' + yn + ' feel understood.';
      if (a === 'opposition') return xn + "'s Sun faces " + yn + "'s Moon across the sky, a traditional marriage link: opposite, complementary and drawn together.";
      if (a === 'square') return xn + "'s Sun and " + yn + "'s Moon form a square, a spark that keeps things alive and asks for patience.";
      return '';
    }
    var ma = signAspect(A.moonSign, B.moonSign);
    var els = [ELEMENTS[A.moonSign % 4], ELEMENTS[B.moonSign % 4]].sort().join('+');
    var cross = [sm(n1, A, n2, B), sm(n2, B, n1, A)].filter(Boolean);
    var met = 'On ' + C.date + (C.place ? ' in ' + C.place : '') + ', it was ' + art(C.name) + C.name + ' in ' + SIGNS[C.moonSign] + '. ' + MET[C.idx] + ' ' + MET_SIGN[C.moonSign];
    if (C.moonSign === A.moonSign || C.moonSign === B.moonSign) met += ' That night the moon was passing through ' + (C.moonSign === A.moonSign ? n1 : n2) + "'s Moon sign. In relationship astrology, that is a meeting the heart recognises.";
    return [
      { h: n1 + "'s moon", p: person(A) },
      { h: n2 + "'s moon", p: person(B) },
      { h: 'How your moons meet', p: 'Moon in ' + SIGNS[A.moonSign] + ', Moon in ' + SIGNS[B.moonSign] + '. ' + ELEMENT_PAIR[els] + ' ' + MOON_ASPECT[ma] },
      { h: 'Sun and moon', p: cross.length ? cross.join(' ') : 'Your Suns and Moons form no classic link, so your bond is written in your moons alone, which makes it all the more yours.' },
      { h: 'The night it began', p: met },
      { h: 'What your moons ask of you', p: ADVICE[ma] }
    ];
  }

  /* ---------- page wiring ---------- */
  var DESIGN_KEY = 'om_design_v1';
  var state = { theme: 'midnight', revealed: false };
  var FIELDS = ['n1', 'a', 'ta', 'pa', 'n2', 'b', 'tb', 'pb', 'c', 't', 'city', 'words'];
  function loadDesign() { try { return JSON.parse(localStorage.getItem(DESIGN_KEY) || 'null'); } catch (e) { return null; } }
  function saveDesign(d) { try { localStorage.setItem(DESIGN_KEY, JSON.stringify(d)); return true; } catch (e) { return false; } }
  function values() { var o = {}; FIELDS.forEach(function (f) { var e = $(f); o[f] = e ? e.value : ''; }); return o; }

  function stars(svg, n, w, h, seed, rmin, rmax, op) {
    var x = seed, d = '';
    function rnd() { x = (x * 16807) % 2147483647; return x / 2147483647; }
    for (var i = 0; i < n; i++) {
      var cx = (rnd() * w).toFixed(1), cy = (rnd() * h).toFixed(1), r = (rmin + rnd() * (rmax - rmin)).toFixed(2);
      d += 'M' + cx + ' ' + cy + ' m-' + r + ' 0 a' + r + ' ' + r + ' 0 1 0 ' + (2 * r).toFixed(2) + ' 0 a' + r + ' ' + r + ' 0 1 0 -' + (2 * r).toFixed(2) + ' 0 ';
    }
    var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d); p.setAttribute('fill', '#F3EBDD'); p.setAttribute('opacity', op);
    svg.appendChild(p);
  }


  /* ---------- the moon reading PDF, previewed on the page (mirrors lib/reading-pdf.js) ---------- */
  function starsSVG(n, seed, color, avoid) {
    var x = seed, d = '';
    function rnd() { x = (x * 16807) % 2147483647; return x / 2147483647; }
    for (var i = 0; i < n; i++) {
      var cx = rnd() * 612, cy = rnd() * 792, r = 0.25 + rnd() * rnd() * 1.1, op = 0.18 + rnd() * 0.5;
      if (avoid && avoid(cx, cy)) continue;
      d += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="' + r.toFixed(2) + '" fill="' + color + '" opacity="' + op.toFixed(2) + '"/>';
    }
    return '<svg class="pp-stars" viewBox="0 0 612 792" preserveAspectRatio="none" aria-hidden="true">' + d + '</svg>';
  }
  function seedOf(str) { var h = 7; String(str).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) % 2147483647; }); return h || 7; }
  function capFirst(t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); }
  function tidyReading(t) { return String(t || '').replace(/\s*Add a birth time to be sure\./g, ''); }
  function isLightHex(hex) { var n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 160; }
  function medal(m, id, th, size) {
    return '<span class="pp-medal" style="width:calc(' + (size * 1.24) + ' * var(--pt));background:' + th.bg + ';border-color:' + th.gold + '"><span style="width:calc(' + size + ' * var(--pt))">' + moonSVG(m, id, th.earth, false) + '</span></span>';
  }
  function renderReadingPages(el, o, theme, idp) {
    if (!el) return;
    var th = THEMES[theme] || THEMES.midnight, b = build(o), secs = reading(o, b), names = b.n1 + ' & ' + b.n2;
    var band = isLightHex(th.bg) ? th.gold : th.bg;
    var foot = function (n) { return '<div class="pp-foot"><span>OUR MOONS &nbsp;·&nbsp; ' + esc(names.toUpperCase()) + '</span><span>' + n + '</span></div>'; };
    var kick = function (t) { return '<div class="pp-kick">' + t + '</div>'; };
    var nameSize = Math.min(40, 480 / Math.max(1, names.length * 0.42));
    var cover = '<div class="pp-page" style="background:' + th.bg + ';color:' + th.text + '">' +
      starsSVG(110, seedOf(names), th.gold, function (x, y) { return (x > 90 && x < 522 && y > 200 && y < 700) || (x > 70 && x < 542 && [[56, 100], [118, 196], [712, 742]].some(function (r) { return y > r[0] && y < r[1]; })); }) +
      '<div class="pp-border" style="border-color:' + th.gold + '"></div>' +
      '<div class="pp-cover">' +
      '<div class="pp-brand" style="color:' + th.gold + '">OUR MOONS</div><div class="pp-brand-rule" style="background:' + th.gold + '"></div>' +
      '<div class="pp-sub" style="color:' + th.muted + '">A RELATIONSHIP MOON READING</div>' +
      '<div class="pp-names" style="font-size:calc(' + nameSize.toFixed(1) + ' * var(--pt))">' + esc(names) + '</div>' +
      '<div class="pp-art" style="border-color:' + th.gold + '">' + printSVG(b, { width: 1000, height: 1250, theme: theme, words: o.words, idp: idp + 'art', revealed: true, miles: usesMiles() }) + '</div>' +
      '<div class="pp-made" style="color:' + th.muted + '">Made for ' + esc(names) + '<span style="color:' + th.gold + '">OURMOONSCO.COM</span></div></div></div>';

    var person = function (c, sec, name, i) {
      var born = [c.m.date, c.m.place].filter(Boolean).join(', ');
      var rows = [['Moon in', SIGNS[c.m.moonSign]], ['Sun in', SIGNS[c.m.sunSign]], ['Moon lit', c.m.pct + '%'], ['Born', born]].filter(function (r) { return r[1]; });
      return '<div class="pp-person"><div class="pp-head">' + medal(c.m, idp + 'p' + i, th, 66) + '<div><div class="pp-pname">' + esc(name) + '</div><div class="pp-phase">' + esc(capFirst(c.m.name)) + '</div></div></div>' +
        '<dl class="pp-facts">' + rows.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '</dl>' +
        '<p class="pp-p">' + esc(tidyReading(sec.p)) + '</p></div>';
    };
    var p2 = '<div class="pp-page pp-paper"><div class="pp-band" style="background:' + band + '"></div><div class="pp-in">' +
      kick('I &nbsp;·&nbsp; YOUR MOONS') + '<div class="pp-title">Two moons, two hearts</div>' +
      '<div class="pp-cols">' + person(b.cols[0], secs[0], b.n1, 0) + person(b.cols[2], secs[1], b.n2, 1) + '</div>' +
      '<div class="pp-rule"></div>' +
      kick(esc(secs[2].h.toUpperCase())) + '<p class="pp-p pp-wide">' + esc(tidyReading(secs[2].p)) + '</p>' +
      kick(esc(secs[3].h.toUpperCase())) + '<p class="pp-p pp-wide">' + esc(tidyReading(secs[3].p)) + '</p>' +
      '</div>' + foot(2) + '</div>';

    var met = b.cols[1].m;
    var p3 = '<div class="pp-page pp-paper"><div class="pp-band" style="background:' + band + '"></div><div class="pp-in">' +
      kick('II &nbsp;·&nbsp; THE NIGHT YOU MET') + '<div class="pp-title">The night it began</div>' +
      '<div class="pp-panel" style="background:' + th.bg + '">' + starsSVG(70, seedOf(names + 'n'), th.gold, function (x, y) { return Math.hypot(x - 306, y - 396) < 140; }) +
      '<span class="pp-bigmoon">' + moonSVG(met, idp + 'n', th.earth, false) + '</span>' +
      '<div class="pp-cap" style="color:' + th.gold + '">' + esc((capFirst(met.name) + '  ·  ' + met.pct + '% lit').toUpperCase()) + '</div>' +
      '<div class="pp-capsub" style="color:' + th.muted + '">' + esc([met.date, met.place, SIGNS[met.moonSign] ? 'Moon in ' + SIGNS[met.moonSign] : ''].filter(Boolean).join('  ·  ')) + '</div></div>' +
      '<p class="pp-p pp-wide pp-night">' + esc(tidyReading(secs[4].p)) + '</p>' +
      '<div class="pp-close"><div class="pp-mini-rule"></div>' + kick(esc(secs[5].h.toUpperCase())) +
      '<div class="pp-quote">' + esc(tidyReading(secs[5].p)) + '</div>' +
      '<div class="pp-trio">' + b.cols.map(function (c, i) { return medal(c.m, idp + 't' + i, th, 24); }).join('') + '</div>' +
      '<div class="pp-method">Calculated from the real sky: the phase and position of the Moon for each date, time and place you gave us.</div></div>' +
      '</div>' + foot(3) + '</div>';
    el.innerHTML = '<div class="pp-fan">' + cover + p2 + p3 + '</div>';
  }
  var pdfTimer = null, SAMPLE = { a: '1994-06-12', ta: '', pa: 'Adelaide, Australia', b: '1992-09-03', tb: '', pb: 'Toronto, Canada', c: '2019-11-22', t: '21:00', city: 'Montréal, Canada', n1: 'Amanda', n2: 'Josh', words: '' };
  function updatePdfPreview(o, theme, mine) {
    var el = $('pdf-preview'); if (!el) return;
    clearTimeout(pdfTimer);
    pdfTimer = setTimeout(function () {
      renderReadingPages(el, mine ? o : SAMPLE, mine ? theme : 'midnight', 'rp');
      var cap = $('pdf-caption');
      if (cap) cap.textContent = mine
        ? 'This is yours, ' + first(o.n1, 'you') + ' & ' + first(o.n2, PARTNER.toLowerCase()) + '. It updates as you change your details and colours.'
        : 'Shown with an example couple. Create your moons above and this becomes yours.';
    }, 250);
  }

  function update() {
    var o = values(), b = build(o);
    renderPrint($('preview-print'), b, state.theme, o.words, state.revealed, 'pv');
    ['pa', 'pb', 'city'].forEach(function (k) {
      var h = hint(o[k]), el = $('hint-' + k); el.textContent = h.text; el.className = 'hint ' + h.cls;
      var dl = $('dl-' + k); dl.innerHTML = suggest(o[k]).map(function (s) { return '<option value="' + esc(s) + '"></option>'; }).join('');
    });
    $('words-left').textContent = (40 - String(o.words || '').length) + ' characters left';
    $('theme-name').textContent = THEMES[state.theme].name;
    document.querySelectorAll('#swatches button').forEach(function (btn) { btn.setAttribute('aria-pressed', String(btn.dataset.theme === state.theme)); });
    updatePdfPreview(o, state.theme, state.revealed);
    if (state.revealed) {
      $('preview-caption').hidden = false;
      $('preview-caption').textContent = 'Born under a ' + b.A.name + ' and a ' + b.B.name + '. Met under a ' + b.C.name + '.';
      paintStats(b);
      var secs = reading(o, b);
      $('reading-body').innerHTML = secs.map(function (s) { return '<div class="sec"><div class="sec-h">' + esc(s.h) + '</div><p>' + esc(s.p) + '</p></div>'; }).join('');
    }
  }

  function paintStats(b) {
    var el = $('our-numbers'); if (!el) return;
    var st = stats(b, usesMiles()), items = [];
    if (st.km != null) items.push(st.same ? ['Same city', 'where you were both born'] : [st.dist.toLocaleString('en-US') + ' ' + st.unit, 'between where you were born']);
    if (st.moons) items.push([st.moons.toLocaleString('en-US') + ' full moons', 'before you met']);
    items.push(['One night', b.C.place ? 'in ' + b.C.place : 'that changed everything']);
    el.innerHTML = items.map(function (x) { return '<div><strong>' + esc(x[0]) + '</strong><span>' + esc(x[1]) + '</span></div>'; }).join('');
    el.hidden = false;
    var places = [b.A.place, b.B.place, b.C.place].filter(function (x, i, a) { return x && a.indexOf(x) === i; });
    var sky = $('sky-note');
    if (sky) { sky.textContent = places.length ? 'Calculated from the real sky over ' + (places.length > 1 ? places.slice(0, -1).join(', ') + ' and ' + places[places.length - 1] : places[0]) + ', each in its own time zone.' : ''; sky.hidden = !places.length; }
  }

  /* ---------- "email me my moons": save the design and get a link back to it ---------- */
  function b64url(str) { return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64url(str) { str = String(str).replace(/-/g, '+').replace(/_/g, '/'); while (str.length % 4) str += '='; return decodeURIComponent(escape(atob(str))); }
  function designFromUrl() {
    try {
      var d = new URLSearchParams(location.search).get('d'); if (!d) return null;
      var j = JSON.parse(unb64url(d)); if (!j || !j.f) return null;
      var f = {}; FIELDS.forEach(function (k) { if (j.f[k] != null) f[k] = String(j.f[k]).slice(0, 60); });
      return { fields: f, theme: THEMES[j.t] ? j.t : 'midnight', lead: j.l || null };
    } catch (e) { return null; }
  }
  function initSave() {
    var form = $('save-form'); if (!form) return;
    fetch('/api/save-design').then(function (r) { return r.json(); }).then(function (j) { if (j && j.enabled) $('save-box').hidden = false; }).catch(function () {});
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = $('save-email').value.trim(), btn = $('save-btn'), msg = $('save-msg');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'Please check your email address.'; msg.className = 'small save-msg warn'; return; }
      btn.disabled = true; msg.textContent = 'Sending your moons…'; msg.className = 'small save-msg';
      var o = values();
      fetch('/api/save-design', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, fields: o, theme: state.theme, consent: $('save-consent').checked, miles: usesMiles(), page: PAGE }) })
        .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
        .then(function (res) {
          if (!res.ok) throw new Error(res.j && res.j.error);
          var prev = loadDesign() || {};
          saveDesign({ fields: o, theme: state.theme, savedAt: Date.now(), lead: res.j.lead || prev.lead || null, partner: PARTNER, page: PAGE });
          msg.textContent = 'Sent. Check your inbox for your three moons.'; msg.className = 'small save-msg ok';
          form.querySelector('.save-row').hidden = true; form.querySelector('.save-consent').hidden = true;
          if (window.omStage) window.omStage('save_design');
          var track = function () { if (window.omTrack) window.omTrack('Lead', { content_name: 'Saved design' }); };
          (window.omIdentify ? window.omIdentify(email) : Promise.resolve()).then(track, track);
        })
        .catch(function () { btn.disabled = false; msg.textContent = "Sorry, we couldn't send that. Please try again."; msg.className = 'small save-msg warn'; });
    });
  }

  function initPrices() {
    var C = window.OM_CATALOG; if (!C) return;
    document.querySelectorAll('[data-from]').forEach(function (n) { n.textContent = 'From ' + C.money(C.fromPrice(n.dataset.from)); });
  }

  function initGallery() {
    var main = $('gallery'); if (!main) return;
    var thumbs = document.querySelectorAll('.thumbs button');
    thumbs.forEach(function (t) {
      t.addEventListener('click', function () {
        var i = t.dataset.slide;
        main.querySelectorAll('[data-slide]').forEach(function (s) { s.hidden = s.dataset.slide !== i; });
        thumbs.forEach(function (x) { x.setAttribute('aria-current', String(x === t)); });
      });
    });
    var hero = { a: '1994-06-12', ta: '', pa: 'Adelaide, Australia', b: '1992-09-03', tb: '', pb: 'Toronto, Canada', c: '2019-11-22', t: '21:00', city: 'Montréal, Canada', n1: 'Amanda', n2: 'Josh' };
    renderPrint($('hero-print'), build(hero), 'midnight', 'Two moons. Then ours.', true, 'hp');
  }

  function init() {
    if (!$('builder')) return;
    var sky = $('builder-stars'), lastW = 0;
    function paintSky() {
      var box = sky.parentNode.getBoundingClientRect(), w = Math.round(box.width), h = Math.round(box.height);
      if (!w || !h || Math.abs(w - lastW) < 40 && sky.childNodes.length && sky.dataset.h == h) return;
      lastW = w; sky.dataset.h = h;
      sky.setAttribute('viewBox', '0 0 ' + w + ' ' + h); sky.setAttribute('preserveAspectRatio', 'none');
      while (sky.firstChild) sky.removeChild(sky.firstChild);
      var area = w * h;
      stars(sky, Math.round(area / 6500), w, h, 5, 0.6, 1.1, 0.3); stars(sky, Math.round(area / 45000), w, h, 53, 1.1, 1.7, 0.6);
    }
    var skyTimer; window.addEventListener('resize', function () { clearTimeout(skyTimer); skyTimer = setTimeout(paintSky, 200); });
    initGallery(); initPrices(); initSave();
    var fromLink = designFromUrl(), saved = loadDesign();
    if (fromLink) {
      saved = { fields: fromLink.fields, theme: fromLink.theme, savedAt: Date.now(), lead: fromLink.lead || (saved && saved.lead) || null, partner: PARTNER, page: PAGE };
      saveDesign(saved);
      try { history.replaceState(null, '', location.pathname + '#create'); } catch (e) {}
    }
    if (saved && saved.fields) {
      FIELDS.forEach(function (f) { if ($(f) && saved.fields[f] != null) $(f).value = saved.fields[f]; });
      if (THEMES[saved.theme]) state.theme = saved.theme;
    }
    FIELDS.forEach(function (f) { var e = $(f); if (e) e.addEventListener('input', update); });
    $('reveal').addEventListener('click', function () {
      var o = values();
      if (!o.a || !o.b || !o.c) { $('reveal-error').hidden = false; return; }
      $('reveal-error').hidden = true;
      state.revealed = true;
      $('reveal-block').hidden = true; $('step2').hidden = false; $('reading').hidden = false;
      update(); paintSky();
      var pc = document.querySelector('.preview-col').getBoundingClientRect();
      if (pc.top > window.innerHeight * 0.6 || pc.bottom < 0) document.querySelector('.preview-col').scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (window.omTrack) window.omTrack('ViewContent', { content_name: 'Three Moons print' });
      if (window.omStage) window.omStage('moons');
    });
    document.querySelectorAll('#swatches button').forEach(function (btn) { btn.addEventListener('click', function () { state.theme = btn.dataset.theme; update(); }); });
    $('continue').addEventListener('click', function () {
      var o = values();
      if (!o.a || !o.b || !o.c) { $('reveal-error').hidden = false; $('reveal-error').scrollIntoView({ block: 'center' }); return; }
      var prev = loadDesign() || {};
      saveDesign({ fields: o, theme: state.theme, savedAt: Date.now(), lead: prev.lead || null, partner: PARTNER, page: PAGE });
      if (window.omTrack) window.omTrack('AddToCart', { content_name: 'Three Moons print' });
      if (window.omStage) window.omStage('continue');
      window.location.href = '/customize';
    });
    if (saved && saved.fields && location.hash === '#create') $('reveal').click();
    if (fromLink) setTimeout(function () { var c = $('create'); if (c) c.scrollIntoView({ block: 'start' }); }, 50);
    update(); paintSky();
  }

  window.OMMoons = { TRAIT: TRAIT, suggest: suggest, hint: hint, build: build, printSVG: printSVG, PRINT_THEMES: PRINT_THEMES, stats: stats, usesMiles: usesMiles, statsLine: statsLine, renderPrint: renderPrint, reading: reading, THEMES: THEMES, esc: esc, first: first, DESIGN_KEY: DESIGN_KEY, loadDesign: loadDesign, saveDesign: saveDesign };

  function start() {
    if (window.Astronomy && window.OM_CITIES) init();
    else window.addEventListener('load', init, { once: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
