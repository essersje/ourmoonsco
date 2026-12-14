/* Our Moons: first-party visit counting for the /admin dashboard.
   Logs which funnel stages each visitor reaches (sales page sections, scroll depth, moon creator,
   quiz screens, print options, checkout). Anonymous: a random visitor ID, the ad campaign they
   came from, and the stage. Sent only to our own server; nothing goes to third parties.
   If a visitor turns analytics off in cookie settings, the ID lasts only for the browser tab.
   Your own browser (marked when you log into /admin) is never counted. */
(function () {
  'use strict';
  if (/(?:^|;\s*)om_internal=1/.test(document.cookie)) { window.omStage = function () {}; window.omAnalytics = { ctx: function () { return {}; } }; return; }

  var LANDINGS = ['/', '/for-him', '/for-her', '/for-us', '/quiz'];
  var ATTR_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
  var ATTR_DAYS = 30;

  // Persistent unless the visitor has switched analytics off, then only for this tab.
  function store() {
    var off = false;
    try { var c = JSON.parse(localStorage.getItem('om_consent_v1') || 'null'); off = !!(c && c.analytics === false); } catch (e) {}
    try { return off ? sessionStorage : localStorage; } catch (e) { return null; }
  }
  var S = store();
  function get(k) { try { return S ? S.getItem(k) || '' : ''; } catch (e) { return ''; } }
  function set(k, v) { try { if (S) S.setItem(k, v); } catch (e) {} }
  if (S === window.sessionStorage) { try { localStorage.removeItem('om_vid'); localStorage.removeItem('om_attr'); } catch (e) {} }

  var memVid = '';
  function visitorId() {
    var v = get('om_vid') || memVid;
    if (!/^[a-z0-9]{8,40}$/i.test(v)) {
      v = ((window.crypto && crypto.randomUUID && crypto.randomUUID()) || (Date.now() + '' + Math.random())).replace(/[^a-z0-9]/gi, '').slice(0, 32);
      set('om_vid', v);
    }
    memVid = v;
    return v;
  }

  // Where this visit came from: UTMs and ad click ids (last click wins, kept 30 days), and the landing page.
  function attribution() {
    var a = {};
    try { a = JSON.parse(get('om_attr') || '{}') || {}; } catch (e) {}
    if (a.ts && Date.now() - a.ts > ATTR_DAYS * 864e5) a = {};
    var q = new URLSearchParams(location.search), fresh = {};
    ATTR_KEYS.forEach(function (k) { var v = q.get(k); if (v) fresh[k] = v.slice(0, 200); });
    if (q.get('fbclid')) fresh.fb = 1;
    if (q.get('ttclid')) fresh.tt = 1;
    var path = location.pathname.replace(/\/+$/, '') || '/';
    if (path === '/index') path = '/';
    var isLanding = LANDINGS.indexOf(path) !== -1;
    var external = !document.referrer || document.referrer.indexOf(location.origin) !== 0;
    if (Object.keys(fresh).length) {
      a = fresh; a.landing = isLanding ? path : a.landing || path; a.ts = Date.now();
    } else if (isLanding && (external || !a.landing)) {
      a.landing = path; a.ts = a.ts || Date.now();
    } else if (!a.landing) {
      a.landing = path; a.ts = Date.now();
    }
    set('om_attr', JSON.stringify(a));
    return a;
  }
  var ATTR = attribution();
  var VID = visitorId();

  var sent = {};
  function send(names) {
    var body = JSON.stringify({ vid: VID, names: names, path: location.pathname.replace(/\/+$/, '') || '/', attr: ATTR });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon('/api/e', new Blob([body], { type: 'application/json' }))) return;
      fetch('/api/e', { method: 'POST', body: body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(function () {});
    } catch (e) {}
  }
  /** Log that this visitor reached one or more stages (once each per page load). */
  window.omStage = function () {
    var fresh = Array.prototype.filter.call(arguments, function (n) { return n && !sent[n]; });
    if (!fresh.length) return;
    fresh.forEach(function (n) { sent[n] = 1; });
    send(fresh);
  };
  /** What checkout passes on, so a purchase is credited to the right visitor, campaign and page. */
  window.omAnalytics = { ctx: function () { return { vid: VID, attr: ATTR }; } };

  var path = location.pathname.replace(/\/+$/, '') || '/';
  var isQuiz = path === '/quiz';

  function salesPage() {
    window.omStage('landed');
    // Each section reached = its top came into view. Section keys come from its id or heading id.
    var secs = document.querySelectorAll('main > section');
    var key = function (s) {
      var k = s.id || (s.getAttribute('aria-labelledby') || '').replace(/-title$/, '');
      return k.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 30);
    };
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          var k = key(e.target); if (k) window.omStage('sec_' + k);
          io.unobserve(e.target);
        });
      }, { rootMargin: '0px 0px -35% 0px' });
      secs.forEach(function (s) { io.observe(s); });
    }
    var marks = [25, 50, 75, 100];
    var onScroll = function () {
      var h = document.documentElement.scrollHeight - window.innerHeight;
      if (h <= 0) return;
      var pct = (window.scrollY / h) * 100;
      var hit = marks.filter(function (m) { return pct >= m - 1; }).map(function (m) { return 'scroll_' + m; });
      if (hit.length) window.omStage.apply(null, hit);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  function start() {
    if (isQuiz) window.omStage('landed'); // quiz screens are logged by quiz.js
    else if (document.getElementById('create')) salesPage(); // /, /for-him, /for-her, /for-us
    else if (path === '/thank-you') window.omStage('thankyou_view');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
