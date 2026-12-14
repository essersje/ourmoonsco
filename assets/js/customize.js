/* Our Moons — the print funnel: format, size, frame / paper / depth, review, checkout. */
(function () {
  'use strict';
  var C = window.OM_CATALOG, M = window.OMMoons, cfg = window.OM_CONFIG || {};
  var SEL_KEY = 'om_selection_v1';
  function $(id) { return document.getElementById(id); }
  var esc = M.esc;

  var design = M.loadDesign();
  var sel = C.normalise(readSel());
  function readSel() { try { return JSON.parse(localStorage.getItem(SEL_KEY) || 'null') || {}; } catch (e) { return {}; } }
  function saveSel() { try { localStorage.setItem(SEL_KEY, JSON.stringify(sel)); } catch (e) {} }

  function steps() {
    var list = ['format', 'size'];
    if (sel.format === 'framed') list.push('frame');
    list.push(sel.format === 'canvas' ? 'depth' : 'paper');
    list.push('review');
    return list;
  }
  var TITLES = {
    format: ['How would you like it?', 'Choose how your three moons will live on your wall.'],
    size: ['Choose your size', 'Shown to scale above a sofa, so you can picture it at home.'],
    frame: ['Choose your frame', 'Solid, sustainably sourced wood, ready to hang.'],
    paper: ['Choose your paper', 'Both are matte, so your moons never catch the glare.'],
    depth: ['Choose your canvas depth', 'Your print wraps around a wooden frame.'],
    review: ['Review your print', 'Check everything once more before checkout.']
  };
  var current = 'format';

  /* ---------- preview ---------- */
  function paintPreview() {
    var mock = $('mockup'), print = $('mock-print');
    var f = sel.format, frame = sel.frame ? C.frames[sel.frame] : null;
    mock.className = 'mockup ' + f + (sel.depth ? ' ' + sel.depth : '');
    mock.style.borderColor = frame ? frame.color : '';
    mock.style.setProperty('--frame-edge', frame ? frame.edge : 'transparent');
    var z = C.sizes[sel.size];
    mock.style.aspectRatio = z.w + ' / ' + z.h;
    M.renderPrint(print, M.build(design.fields), design.theme, design.fields.words, true, 'cz', z.h / z.w);
    // room view: wall represents 260 cm across
    var room = $('room-print');
    room.style.width = (z.w / 260 * 100) + '%';
    room.style.aspectRatio = z.w + ' / ' + z.h;
    room.style.borderColor = frame ? frame.color : 'transparent';
    room.style.borderWidth = f === 'framed' ? '3px' : '0';
    room.style.background = (M.THEMES[design.theme] || M.THEMES.midnight).bg;
    room.className = 'room-print ' + f;
    $('mock-desc').textContent = C.describe(sel);
  }

  /* ---------- option markup ---------- */
  function radio(name, value, checked, inner, extraClass) {
    return '<label class="opt ' + (extraClass || '') + '"><input type="radio" name="' + name + '" value="' + value + '"' + (checked ? ' checked' : '') + '><span class="opt-body">' + inner + '</span></label>';
  }
  // Delivery times for the review step: Gelato's US order-to-door estimates, plus Express where offered.
  function shipText(s) {
    var std = C.express.standardDays[s.format], fast = C.express.days[s.format], ex = C.expressPrice(s);
    return 'Printed in the US and delivered with tracking in ' + std[0] + '–' + std[1] + ' days from your order.' +
      (ex != null ? ' <strong>Need it sooner?</strong> Choose Express shipping at checkout (' + C.money(ex) + '): ' + fast[0] + '–' + fast[1] + ' days.' : '');
  }
  // Upgrade price, showing the regular price struck through during a holiday offer.
  function deal(o) { return C.addFor(o, sel.size, sel.format) < C.regularAdd(o, sel.size); }
  function addLabel(o) {
    var now = C.addFor(o, sel.size, sel.format), reg = C.regularAdd(o, sel.size);
    if (!reg) return 'Included';
    return (now < reg ? '<span class="strike">+' + C.money(reg) + '</span>' : '') + (now ? '+' + C.money(now) : 'Free');
  }
  function priceFor(over) { var s = C.normalise(Object.assign({}, sel, over)); return C.printPrice(s); }

  function renderStep() {
    var list = steps(), i = list.indexOf(current), body = '';
    if (i < 0) { current = 'format'; i = 0; }
    $('step-count').textContent = 'Step ' + (i + 1) + ' of ' + list.length;
    $('progress-bar').style.width = ((i + 1) / list.length * 100) + '%';
    $('step-title').textContent = TITLES[current][0];
    $('step-sub').textContent = TITLES[current][1];

    if (current === 'format') {
      body = '<div class="opts">' + ['framed', 'poster', 'canvas'].map(function (k) {
        var f = C.formats[k];
        return radio('format', k, sel.format === k,
          '<span class="opt-top"><strong>' + f.name + '</strong>' + (f.popular ? '<span class="badge">Best for gifting</span>' : '') + '</span>' +
          '<span class="opt-blurb">' + f.blurb + '</span><span class="opt-price">From ' + C.money(C.fromPrice(k)) + '</span>');
      }).join('') + '</div>';
    }
    if (current === 'size') {
      body = '<div class="opts">' + ['s', 'm', 'l'].map(function (k) {
        var z = C.sizes[k];
        return radio('size', k, sel.size === k,
          '<span class="opt-top"><strong>' + z.name + '</strong><span class="opt-price">' + C.money(priceFor({ size: k })) + '</span></span>' +
          '<span class="opt-blurb">' + z.cm + ' · ' + z.inch + '</span><span class="opt-note">' + z.note + '</span>');
      }).join('') + '</div>';
    }
    if (current === 'frame') {
      body = '<div class="opts swatch-opts">' + Object.keys(C.frames).map(function (k) {
        var fr = C.frames[k];
        return radio('frame', k, sel.frame === k,
          '<span class="frame-chip" style="background:' + fr.color + ';border-color:' + fr.edge + '"></span><strong>' + fr.name + '</strong><span class="opt-blurb">Included</span>', 'swatch');
      }).join('') + '</div>';
    }
    if (current === 'paper') {
      body = '<div class="opts">' + Object.keys(C.papers).map(function (k) {
        var p = C.papers[k];
        return radio('paper', k, sel.paper === k,
          '<span class="opt-top"><strong>' + p.name + '</strong><span class="opt-price">' + addLabel(p) + '</span></span><span class="opt-blurb">' + p.blurb + '</span>' +
          (deal(p) ? '<span class="badge holiday">' + p.holiday.label + '</span>' : ''));
      }).join('') + '</div>';
    }
    if (current === 'depth') {
      body = '<div class="opts">' + Object.keys(C.depths).map(function (k) {
        var d = C.depths[k];
        return radio('depth', k, sel.depth === k,
          '<span class="opt-top"><strong>' + d.name + '</strong><span class="opt-price">' + addLabel(d) + '</span></span><span class="opt-blurb">' + d.blurb + '</span>');
      }).join('') + '</div>';
    }
    if (current === 'review') {
      var s = sel, z = C.sizes[s.size], sub = C.subtotal(s), ship = C.shippingFor(sub), b = M.build(design.fields), secs = M.reading(design.fields, b);
      var rows = [
        ['Your design', esc(M.first(design.fields.n1, 'You')) + ' &amp; ' + esc(M.first(design.fields.n2, design.partner || 'Him')) + ' · ' + esc(C.themes[design.theme] || 'Midnight') + ' · “' + esc(M.first(design.fields.words, 'Two moons. Then ours.')) + '”', (design.page || '/') + '#create'],
        ['Format', C.formats[s.format].name, 'format'],
        ['Size', z.name + ', ' + z.cm + ' (' + z.inch + ')', 'size']
      ];
      if (s.frame) rows.push(['Frame', C.frames[s.frame].name, 'frame']);
      if (s.paper) rows.push(['Paper', C.papers[s.paper].name, 'paper']);
      if (s.depth) rows.push(['Depth', C.depths[s.depth].name, 'depth']);
      rows.push(['Moon reading', 'Designed PDF, our gift to you', '']);
      var hol = window.OMHoliday ? window.OMHoliday.html('note') : '';
      body = (hol ? '<p class="holiday-note">' + hol + '</p>' : '') + '<dl class="review">' + rows.map(function (r) {
        var link = !r[2] ? '' : r[2].charAt(0) === '/' ? '<a href="' + r[2] + '">Edit</a>' : '<button type="button" class="linkbtn" data-goto="' + r[2] + '">Edit</button>';
        return '<div><dt>' + r[0] + '</dt><dd>' + r[1] + '</dd><dd class="edit">' + link + '</dd></div>';
      }).join('') + '</dl>' +
        '<div class="totals">' +
        '<div><span>Print</span><span>' + C.money(C.printPrice(s)) + '</span></div>' +
        '<div><span>Moon reading (PDF)</span><span>Our gift</span></div>' +
        '<div><span>Shipping</span><span>' + (ship ? C.money(ship) : 'Free') + '</span></div>' +
        '<div class="grand"><span>Total (USD)</span><span>' + C.money(sub + ship) + '</span></div>' +
        (ship ? '<p class="nudge">Framed prints always ship free.' + (s.format !== 'framed' ? ' <button type="button" class="linkbtn" data-switch="framed">Switch to framed (' + C.money(C.printPrice(Object.assign({}, s, { format: 'framed', frame: null, paper: null, depth: null }))) + ')</button>' : '') + '</p>' : '<p class="nudge ok">You get free US shipping.</p>') +
        '<p class="small">Sales tax, if any, is shown at checkout. We ship to US addresses.</p></div>' +
        '<p class="small">' + shipText(s) + ' Please check every name, date and city: if you spot a typo after ordering, you have 12 hours to fix it, free. If anything arrives damaged or with a mistake on our side, we reprint it free. <a href="/returns">Returns &amp; refunds</a></p>' +
        '<div class="card-preview" aria-label="Your moon reading"><div class="eyebrow">A gift from us: your moon reading</div>' +
        secs.slice(0, 2).map(function (s) { return '<div class="sec-h">' + esc(s.h) + '</div><p>' + esc(s.p) + '</p>'; }).join('') +
        '<p class="fade">…plus how your moons meet, your Sun and Moon, the night it began and what your moons ask of you. ' + C.reading.blurb + '</p></div>';
    }
    $('step-body').innerHTML = body;
    $('back').hidden = i === 0;
    $('next').hidden = current === 'review';
    $('checkout').hidden = current !== 'review';
    $('next').textContent = list[i + 1] === 'review' ? 'Review my print →' : 'Continue →';
    paintBar();
    paintPreview();
  }

  function paintBar() {
    var sub = C.subtotal(sel), ship = C.shippingFor(sub);
    $('bar-total').textContent = C.money(sub);
    $('bar-ship').textContent = ship ? 'Free shipping over ' + C.money(C.freeShippingThreshold) : 'Free shipping';
  }

  function go(step, push) {
    current = step;
    renderStep();
    if (window.omStage) window.omStage('cz_' + step);
    if (push !== false) history.pushState({ step: step }, '', '/customize?step=' + step);
    var top = $('step-title').getBoundingClientRect().top;
    if (top < 0 || top > window.innerHeight * 0.5) $('step-title').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('step-title').focus({ preventScroll: true });
  }

  function onChange(e) {
    var t = e.target;
    if (t.name && t.type === 'radio') {
      sel[t.name] = t.value;
      sel = C.normalise(sel);
    }
    saveSel();
    paintBar(); paintPreview();
  }

  function checkout() {
    var btn = $('checkout'), status = $('checkout-status');
    btn.disabled = true; status.hidden = false; status.textContent = 'Opening secure checkout…';
    var b = M.build(design.fields), f = design.fields;
    var payload = Object.assign({}, sel, {
      theme: design.theme, words: M.first(f.words, 'Two moons. Then ours.'),
      n1: b.n1, n2: b.n2, a: f.a, ta: f.ta, pa: f.pa, b: f.b, tb: f.tb, pb: f.pb, c: f.c, t: f.t, city: f.city,
      phases: [b.A.name, b.C.name, b.B.name].join(' | '),
      lead: design.lead || '', miles: M.usesMiles ? M.usesMiles() : false
    }, { ads: window.omAdIds ? window.omAdIds() : { mk: false }, om: window.omAnalytics ? window.omAnalytics.ctx() : null });
    if (window.omStage) window.omStage('checkout_click');
    if (window.omTrack) window.omTrack('InitiateCheckout', { value: (C.subtotal(sel) / 100), currency: 'USD' });
    fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (res.ok && res.j.url) { window.location.href = res.j.url; return; }
        var e = new Error((res.j && res.j.error) || 'Checkout is unavailable right now.'); e.detail = res.j && res.j.detail; throw e;
      })
      .catch(function (e) {
        btn.disabled = false;
        var msg = e && e.message && !/fetch|network|JSON/i.test(e.message) ? e.message : 'We couldn’t reach checkout.';
        status.innerHTML = esc(msg) + ' Please try again, or email us at <a href="mailto:' + esc(cfg.email) + '">' + esc(cfg.email) + '</a> and we’ll take your order personally.' +
          (e && e.detail ? '<br><span class="small" style="opacity:.7">Details: ' + esc(e.detail) + '</span>' : '');
        if (window.console) console.error('checkout failed', e && e.message, e && e.detail);
      });
  }

  function init() {
    // Send people back to the landing page they designed on.
    var home = (design && design.page) || '/';
    document.querySelectorAll('a[href="/#create"]').forEach(function (a) { a.href = home + '#create'; });
    if (!design || !design.fields || !design.fields.a) { $('no-design').hidden = false; $('funnel').hidden = true; return; }
    var q = new URLSearchParams(location.search).get('step');
    if (q && steps().indexOf(q) >= 0) current = q;
    history.replaceState({ step: current }, '', '/customize?step=' + current);
    if (window.omStage) window.omStage('customize_view', 'cz_' + current);
    $('step-body').addEventListener('change', onChange);
    $('step-body').addEventListener('click', function (e) {
      var g = e.target.getAttribute && e.target.getAttribute('data-goto'); if (g) go(g);
      var sw = e.target.getAttribute && e.target.getAttribute('data-switch');
      if (sw) { sel.format = sw; sel = C.normalise(sel); saveSel(); go('frame'); }
    });
    $('next').addEventListener('click', function () { var l = steps(); go(l[l.indexOf(current) + 1]); });
    $('back').addEventListener('click', function () { var l = steps(); go(l[Math.max(0, l.indexOf(current) - 1)]); });
    $('checkout').addEventListener('click', checkout);
    window.addEventListener('popstate', function (e) { if (e.state && e.state.step) go(e.state.step, false); });
    renderStep();
  }
  init();
})();
