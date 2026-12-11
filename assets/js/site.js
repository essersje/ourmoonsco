/* Our Moons — shared behaviour: cookie consent, privacy choices, footer year. */
(function () {
  'use strict';
  var KEY = 'om_consent_v1';
  var cfg = window.OM_CONFIG || {};
  var gpc = navigator.globalPrivacyControl === true;

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; }
  }
  function save(c) {
    var rec = { analytics: !!c.analytics, marketing: !!c.marketing && !gpc, ts: new Date().toISOString(), gpc: gpc };
    try { localStorage.setItem(KEY, JSON.stringify(rec)); } catch (e) {}
    apply(rec);
    document.dispatchEvent(new CustomEvent('om:consent', { detail: rec }));
    return rec;
  }

  var pixelLoaded = false;
  function loadPixel() {
    if (pixelLoaded || !cfg.metaPixelId) return;
    pixelLoaded = true;
    /* Meta Pixel base code, loaded only with marketing consent. */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', cfg.metaPixelId);
    window.fbq('track', 'PageView');
  }
  var ttLoaded = false;
  function loadTikTok() {
    if (ttLoaded || !cfg.tiktokPixelId) return;
    ttLoaded = true;
    /* TikTok Pixel base code, loaded only with marketing consent. */
    !function (w, d, t) {
      w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"],ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(
var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e},ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js",o=n&&n.partner;ttq._i=ttq._i||{},ttq._i[e]=[],ttq._i[e]._u=r,ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]=n||{};n=document.createElement("script")
;n.type="text/javascript",n.async=!0,n.src=r+"?sdkid="+e+"&lib="+t;e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)};

      ttq.load(cfg.tiktokPixelId);
      ttq.page();
    }(window, document, 'ttq');
  }

  /* Remember a TikTok ad click id (?ttclid=) for this visit, only once marketing is allowed. */
  function keepClickId() {
    try {
      var c = new URLSearchParams(location.search).get('ttclid');
      if (c && /^[A-Za-z0-9._-]{1,300}$/.test(c)) sessionStorage.setItem('om_ttclid', c);
    } catch (e) {}
  }
  function apply(rec) { if (rec && rec.marketing && !gpc) { keepClickId(); loadPixel(); loadTikTok(); } }

  /* What checkout needs to report the purchase to TikTok's Events API: only with marketing consent. */
  window.omAdIds = function () {
    var rec = read();
    if (!(rec && rec.marketing && !gpc)) return { mk: false };
    var ttp = (document.cookie.match(/(?:^|;\s*)_ttp=([^;]+)/) || [])[1] || '';
    var clid = ''; try { clid = sessionStorage.getItem('om_ttclid') || ''; } catch (e) {}
    return { mk: true, ttp: decodeURIComponent(ttp), ttclid: clid };
  };

  /* Meta event names that TikTok calls something else. */
  var TT_EVENTS = { Lead: 'SubmitForm', Purchase: 'CompletePayment' };

  /* Public helper so other scripts can fire marketing events only when allowed. */
  window.omTrack = function (event, data) {
    var rec = read();
    if (!(rec && rec.marketing && !gpc)) return;
    if (window.fbq) window.fbq('track', event, data || {});
    if (window.ttq && ttLoaded) window.ttq.track(TT_EVENTS[event] || event, data || {});
  };

  function el(html) { var d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }

  var banner, dialog;
  function hideBanner() { if (banner) { banner.remove(); banner = null; } }
  function showBanner() {
    if (banner) return;
    banner = el(
      '<section class="cookie-banner" role="region" aria-label="Cookie choices">' +
      '<p>We use essential storage to run this site. With your permission we also use marketing cookies to measure our ads on Meta and TikTok. ' +
      (gpc ? 'Your browser sends a Global Privacy Control signal, so marketing cookies stay off. ' : '') +
      '<a href="/cookies">Cookie policy</a></p>' +
      '<div class="actions">' +
      '<button type="button" class="btn ghost" data-act="prefs">Preferences</button>' +
      '<button type="button" class="btn ghost" data-act="reject">Reject non-essential</button>' +
      '<button type="button" class="btn" data-act="accept">Accept all</button>' +
      '</div></section>');
    banner.addEventListener('click', function (e) {
      var act = e.target.getAttribute && e.target.getAttribute('data-act');
      if (act === 'accept') { save({ analytics: true, marketing: true }); hideBanner(); }
      if (act === 'reject') { save({ analytics: false, marketing: false }); hideBanner(); }
      if (act === 'prefs') openPrefs();
    });
    document.body.appendChild(banner);
  }
  function openPrefs() {
    var rec = read() || { analytics: false, marketing: false };
    if (!dialog) {
      dialog = el(
        '<dialog class="cookie-dialog" aria-labelledby="cookie-title"><form method="dialog">' +
        '<h2 id="cookie-title">Cookie preferences</h2>' +
        '<p class="small">Choose what we may use. You can change this any time from "Cookie settings" at the bottom of every page.</p>' +
        '<label class="cookie-opt"><input type="checkbox" checked disabled><div><strong>Essential</strong><span>Remembers your choices and keeps checkout secure. Always on.</span></div></label>' +
        '<label class="cookie-opt"><input type="checkbox" name="analytics"><div><strong>Analytics</strong><span>Helps us understand how the site is used. We don’t run any analytics cookies at the moment.</span></div></label>' +
        '<label class="cookie-opt"><input type="checkbox" name="marketing"><div><strong>Marketing</strong><span>Lets Meta (Facebook and Instagram) and TikTok measure our ads.' + (gpc ? ' Off because your browser sends a Global Privacy Control signal.' : '') + '</span></div></label>' +
        '<div class="actions"><button type="button" class="btn ghost" data-act="reject">Reject non-essential</button><button type="submit" class="btn" value="save">Save choices</button></div>' +
        '</form></dialog>');
      document.body.appendChild(dialog);
      dialog.querySelector('[data-act="reject"]').addEventListener('click', function () { save({ analytics: false, marketing: false }); hideBanner(); dialog.close(); });
      dialog.addEventListener('close', function () {
        if (dialog.returnValue === 'save') {
          save({ analytics: dialog.querySelector('[name=analytics]').checked, marketing: dialog.querySelector('[name=marketing]').checked });
          hideBanner();
        }
      });
    }
    dialog.returnValue = '';
    dialog.querySelector('[name=analytics]').checked = !!rec.analytics;
    var mk = dialog.querySelector('[name=marketing]');
    mk.checked = !!rec.marketing && !gpc; mk.disabled = gpc;
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  }

  document.addEventListener('DOMContentLoaded', function () {
    var rec = read();
    if (rec) apply(rec); else showBanner();
    document.querySelectorAll('[data-cookie-settings]').forEach(function (b) { b.addEventListener('click', openPrefs); });
    document.querySelectorAll('[data-year]').forEach(function (n) { n.textContent = new Date().getFullYear(); });
    document.querySelectorAll('[data-email]').forEach(function (n) { n.textContent = cfg.email; if (n.tagName === 'A') n.href = 'mailto:' + cfg.email; });
  });
})();

/* ---------- holiday deadline messages (dates in config.js) ---------- */
(function () {
  'use strict';
  var h = (window.OM_CONFIG || {}).holiday;
  function parse(d) { var p = String(d || '').split('-').map(Number); return p[0] ? new Date(p[0], p[1] - 1, p[2], 23, 59, 59) : null; }
  function state(now) {
    if (!h) return null;
    now = now || new Date();
    var cut = parse(h.cutoff), day = parse(h.day), exp = parse(h.expressCutoff);
    if (!cut || !day || now > day) return null;
    var at = function (d) {
      return { label: d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), shortLabel: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), days: Math.ceil((d - now) / 864e5) };
    };
    if (now <= cut) return Object.assign({ phase: 'before', name: h.name, express: exp ? at(exp).shortLabel : '' }, at(cut));
    if (exp && now <= exp) return Object.assign({ phase: 'express', name: h.name }, at(exp));
    return { phase: 'after', name: h.name };
  }
  var T = {
    bar: function (s) {
      if (s.phase === 'before') return '<strong>Order by ' + s.label + '</strong> for ' + s.name + ' delivery' + (s.days <= 1 ? ' · Last day' : ' · ' + s.days + ' days left') + (s.express ? ' · Express until ' + s.express : '');
      if (s.phase === 'express') return 'Still time for ' + s.name + ': <strong>choose Express shipping by ' + s.label + '</strong>' + (s.days <= 1 ? ' · Last day' : ' · ' + s.days + ' days left');
      return 'Too late for ' + s.name + ' delivery? <strong>Your moon reading PDF arrives the moment you order.</strong> Give it on the day, the print follows.';
    },
    note: function (s) {
      if (s.phase === 'before') return '<strong>Order by ' + s.label + ' for ' + s.name + '.</strong> Standard shipping takes 4–12 days in the US' + (s.express ? ', or choose Express shipping at checkout until ' + s.express : '') + '.';
      if (s.phase === 'express') return '<strong>Still time for ' + s.name + '.</strong> Choose Express shipping at checkout by ' + s.label + ' and it’s made and delivered before ' + s.name + '.';
      return '<strong>Giving it for ' + s.name + '?</strong> Your moon reading PDF is ready the moment you order. Print the cover, wrap it, and tell them the print is on its way.';
    },
    short: function (s) { return s.phase === 'before' ? 'Order by ' + s.shortLabel + ' for ' + s.name + '.' : s.phase === 'express' ? 'Choose Express by ' + s.shortLabel + ' for ' + s.name + '.' : 'For ' + s.name + ': your reading PDF arrives instantly.'; },
    faq: function (s) {
      if (s.phase === 'express') return 'Yes: choose Express shipping at checkout by ' + s.label + ' and it’s made and delivered before ' + s.name + '. Standard shipping won’t make it in time any more.';
      return s.phase === 'before' ? 'Order by ' + s.label + ' for delivery before ' + s.name + ' with standard shipping' + (s.express ? ', or choose Express shipping by ' + s.express : '') + '. Prints arrive 4–12 days after you order (4–7 days with Express).'
        : 'Delivery before ' + s.name + ' can no longer be guaranteed: prints arrive 4–12 days after you order, or 4–7 days with Express.';
    }
  };
  window.OMHoliday = { state: state, html: function (kind) { var s = state(); return s ? T[kind](s) : ''; } };
  function fill() {
    var s = state(); if (!s) return;
    var bar = document.querySelector('.topbar');
    if (bar) { bar.innerHTML = T.bar(s); bar.classList.add('holiday'); }
    document.querySelectorAll('[data-holiday-note]').forEach(function (el) { el.innerHTML = T.note(s); el.hidden = false; });
    document.querySelectorAll('[data-holiday-short]').forEach(function (el) { el.textContent = T.short(s); });
    document.querySelectorAll('[data-holiday-faq]').forEach(function (el) { el.textContent = T.faq(s); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fill); else fill();
})();
