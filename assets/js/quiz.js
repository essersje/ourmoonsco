/* Our Moons — the moon quiz (/quiz).
   One question per screen, with a bridging page every few questions, then a personal result:
   couple type, honest rarity, full moons together, and the print itself, drawn by the same code
   as the sales page (OMMoons in builder.js). "Choose size & frame" hands the design to /customize.
   Copy lives in the "Our Moons Quiz Funnel Copy" doc. Add ?length=short or ?length=medium to an ad URL
   to test shorter versions of the quiz. */
(function () {
  'use strict';
  var M = window.OMMoons, C = window.OM_CATALOG, cfg = window.OM_CONFIG || {};
  if (!M || !C) return;
  var esc = M.esc;
  function $(id) { return document.getElementById(id); }

  /* ---------- the maths behind the result ---------- */
  var SYNODIC = 29.530588853;
  // How often each phase name on the print comes up (new, waxing crescent, first quarter, waxing gibbous,
  // full, waning gibbous, last quarter, waning crescent). Measured with Astronomy Engine over 1950–2030,
  // using the same thresholds as moon() in builder.js. Every rarity figure on this page comes from these.
  var P = [0.108, 0.181, 0.032, 0.179, 0.108, 0.179, 0.033, 0.180];
  function apart(i, j) { var d = Math.abs(i - j) % 8; return Math.min(d, 8 - d); }
  var TYPE_P = [0, 0, 0, 0, 0], ALIGNED_P = 0;
  P.forEach(function (pi, i) { P.forEach(function (pj, j) { TYPE_P[apart(i, j)] += pi * pj; }); ALIGNED_P += pi * pi * pi; });
  var GROUP_P = { new: P[0], waxing: P[1] + P[2] + P[3], full: P[4], waning: P[5] + P[6] + P[7] };
  function group(idx) { return idx === 0 ? 'new' : idx === 4 ? 'full' : idx < 4 ? 'waxing' : 'waning'; }
  function oneIn(p) { return Math.max(2, Math.round(1 / p)); }
  function analyse(b) {
    var i = b.A.idx, j = b.B.idx, k = b.C.idx, d = apart(i, j);
    var type = i === j && j === k ? 'aligned' : ['mirror', 'kindred', 'tidal', 'horizon', 'opposite'][d];
    var g = group(k);
    return { type: type, group: g, rarity: oneIn(type === 'aligned' ? ALIGNED_P : TYPE_P[d] * GROUP_P[g]) };
  }
  function utcDay(iso) { var p = String(iso || '').split('-').map(Number); return p[0] ? Date.UTC(p[0], p[1] - 1, p[2]) : NaN; }
  function localDay(iso) { var p = String(iso || '').split('-').map(Number); return p[0] ? new Date(p[0], p[1] - 1, p[2]) : null; }
  function todayIso() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fmtDay(d) { return d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }); }
  function moonsTogether() {
    var met = utcDay(S.c), now = utcDay(todayIso());
    var n = Math.floor((now - met) / 864e5 / SYNODIC);
    if (n >= 1) return { n: n };
    var next = null;
    try { var r = window.Astronomy.SearchMoonPhase(180, new Date(met), 60); next = r && r.date; } catch (e) {}
    return { n: 0, next: next };
  }

  /* ---------- copy ---------- */
  // {You}/{you}/{Your}/{your}/{yours}/{you2} read as "they" when the print is a gift for another couple.
  function v(text) {
    var them = S.path === 'c';
    return String(text).replace(/\{(You|you|Your|your|yours|you2|n1|n2)\}/g, function (_, k) {
      if (k === 'n1') return name(1);
      if (k === 'n2') return name(2);
      if (!them) return k === 'you2' ? 'you two' : k;
      return { You: 'They', you: 'they', Your: 'Their', your: 'their', yours: 'theirs', you2: 'them' }[k];
    });
  }
  function name(n) { var s = String(n === 1 ? S.n1 : S.n2).trim(); return s || (n === 1 ? (S.path === 'c' ? 'One of them' : 'You') : (S.path === 'c' ? 'the other' : 'your partner')); }
  function cap(t) { t = String(t || ''); return t.charAt(0).toUpperCase() + t.slice(1); }

  var TYPES = {
    mirror: { name: 'Mirror Moons',
      meaning: '{You} were born under the same moon. Different days, different places, the same light. Mirror Moons tend to understand each other without much explaining: the same jokes land, the same silences feel easy.',
      tension: 'When two people see the world the same way, it’s easy to stop saying what {you} see. Mirror couples can drift into taking each other as given, not out of distance but out of comfort.',
      print: 'shows two matching moons side by side. It’s a reminder that the person who gets {you} most is still worth telling, out loud, now and then.' },
    kindred: { name: 'Kindred Moons',
      meaning: '{Your} birth moons sit next to each other in the cycle, one step apart. Kindred Moons share a rhythm but are rarely in perfect sync. One of {you} usually gets there first, to the idea, the feeling or the decision, and the other follows close behind.',
      tension: 'One step apart can feel like out of step. Small timing gaps (“I already said that”, “why didn’t you tell me sooner?”) are the Kindred couple’s most familiar friction.',
      print: 'places {your} moons one step apart, close enough that one light nearly runs into the other.' },
    tidal: { name: 'Tidal Moons',
      meaning: '{Your} birth moons are a quarter turn apart. When the sun and moon stand at that angle, the tides are at their gentlest. Tidal Moons are often the steadying kind of couple: when one of {you} runs high, the other brings things back to level.',
      tension: 'Balance takes work {you} don’t always see. One of {you} is often quietly holding things steady, and that work can go unnoticed for years.',
      print: 'captures both moons at their quarter angle, two halves of the same balancing act.' },
    horizon: { name: 'Horizon Moons',
      meaning: '{Your} birth moons sit almost across the sky from each other. Horizon Moons usually come from different places, with different families, habits and ways of seeing things, and found each other anyway.',
      tension: '{You} rarely do things the same way, and some arguments are really two upbringings talking. The work for Horizon couples is remembering they’re on the same side of the sky.',
      print: 'holds two very different moons with {your} night between them. The distance was never the point.' },
    opposite: { name: 'Opposite Moons',
      meaning: '{Your} birth moons face each other from opposite sides of the cycle. Opposite Moons are the classic pull of difference: what one of {you} lacks, the other seems to have to spare.',
      tension: 'Opposites attract, and then they negotiate. What drew {you} together at the start can become the thing {you} argue about later. The couples who last keep treating the difference as the gift it was on day one.',
      print: 'sets {your} moons as mirror images across the cycle, each one completing the picture.' },
    aligned: { name: 'Aligned Moons',
      meaning: 'All three of {your} moons are the same: the moon {n1} was born under, the moon {n2} was born under, and the moon that rose the night {you} met.',
      tension: 'A story this neat can make it feel like everything should come easily. It won’t always. But {you} will always have the night the sky repeated itself.',
      print: 'shows the same moon three times. It’s the design people stop and ask about.' }
  };
  var MET = {
    new: '{You} met under a new moon, the dark, quiet start of the cycle, when the sky is at its blankest. In old moon lore it’s the night for beginnings. {You} took that literally.',
    waxing: '{You} met under a waxing moon, growing a little brighter each night. Things started under a waxing moon are said to build.',
    full: '{You} met under a full moon, which only about 1 in ' + oneIn(GROUP_P.full) + ' couples do. It’s the brightest night of the cycle, and the one people remember.',
    waning: '{You} met under a waning moon, as the light was slowly drawing back. It’s the part of the cycle for letting go of what came before, which is exactly what {you} both did.'
  };
  var BAD = {
    drawer: 'most gifts are made to celebrate a day. When the day passes, so does the gift. That’s how they end up in drawers.',
    anyone: 'anything you can pick off a shelf, someone else can pick too. That’s why so many gifts feel interchangeable.',
    feel: 'most objects can’t say anything on their own. A watch or a candle can’t tell anyone why you chose it.',
    late: 'the best gifts are rarely found the week before.',
    home: 'the details of how it started fade first. The date stays, but the night itself gets harder to picture.'
  };
  var REC = {
    a: ['m', 'Picked for gifting: ready to hang the day it arrives.'],
    b: ['l', 'Picked for your wall: big enough to be the thing people ask about.'],
    c: ['m', 'Picked for gifting: they open it, they hang it.']
  };

  /* ---------- state, kept for this tab so a refresh doesn't lose answers ---------- */
  var KEY = 'om_quiz_v1';
  var S = {
    screen: 'intro', length: 'long', path: null, love: null, remember: null, occasion: null, occasionDate: '',
    n1: '', n2: '', a: '', pa: '', b: '', pb: '', c: '', city: '', tend: null, agree: null, hate: null, hateOther: '', story: null,
    theme: 'midnight', words: 'Two moons. Then ours.', lead: null, emailDone: false
  };
  try { var saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); if (saved && saved.screen) Object.keys(S).forEach(function (k) { if (saved[k] !== undefined) S[k] = saved[k]; }); } catch (e) {}
  var qLen = new URLSearchParams(location.search).get('length');
  if (qLen && /^(short|medium|long)$/.test(qLen) && S.screen === 'intro') S.length = qLen;
  function save() { try { sessionStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }
  function fields() { return { n1: S.n1, a: S.a, ta: '', pa: S.pa, n2: S.n2, b: S.b, tb: '', pb: S.pb, c: S.c, t: '21:00', city: S.city, words: S.words }; }

  var EMAIL_ON = false;
  fetch('/api/save-design').then(function (r) { return r.json(); }).then(function (j) { EMAIL_ON = !!(j && j.enabled); }).catch(function () {});

  /* ---------- the flow ---------- */
  var ORDER = ['intro', 'q1', 'q2', 'q3', 'b1', 'q4', 'q5', 'q6', 'b2', 'q7a', 'q7b', 'q8', 'b3', 'q9', 'q10', 'q11', 'q12', 'loading', 'email', 'result'];
  var SKIP = { short: ['q1', 'q2', 'q9', 'q10', 'q11', 'q12'], medium: ['q9', 'q10', 'q12'], long: [] };
  function flow() {
    var skip = SKIP[S.length] || [];
    return ORDER.filter(function (id) {
      if (skip.indexOf(id) >= 0) return false;
      if (id === 'q5' && S.occasion === 'just') return false;
      if (id === 'q10' && S.path === 'b') return false;
      if (id === 'email' && (!EMAIL_ON || S.emailDone)) return false;
      return true;
    });
  }
  function questionsAfter(id) { var f = flow(); return f.slice(f.indexOf(id) + 1).some(function (x) { return /^q/.test(x); }); }

  /* ---------- small builders ---------- */
  function h1(t) { return '<h1 tabindex="-1">' + t + '</h1>'; }
  function reason(t) { return '<p class="qz-reason">' + t + '</p>'; }
  function opts(key, list) {
    return '<div class="qz-opts" role="group">' + list.map(function (o) {
      return '<button type="button" class="qz-opt" data-key="' + key + '" data-val="' + o[0] + '" aria-pressed="' + (S[key] === o[0]) + '">' + esc(o[1]) + '</button>';
    }).join('') + '</div><p class="qz-react" id="qz-react" aria-live="polite"></p>';
  }
  function err() { return '<p class="alert" id="qz-err" role="alert" hidden></p>'; }
  function cont(label) { return '<div class="qz-actions"><button type="button" class="btn gold" data-act="next">' + (label || 'Continue →') + '</button></div>'; }
  var TODAY = todayIso();
  function dateField(key, label, min, max) {
    return '<label class="field" for="qz-' + key + '">' + esc(label) + '<input id="qz-' + key + '" data-field="' + key + '" type="date" min="' + min + '" max="' + max + '" value="' + esc(S[key]) + '"></label>';
  }
  function textField(key, label, max, auto) {
    return '<label class="field" for="qz-' + key + '">' + esc(label) + '<input id="qz-' + key + '" data-field="' + key + '" type="text" maxlength="' + max + '"' + (auto ? ' autocomplete="' + auto + '"' : '') + ' value="' + esc(S[key]) + '"></label>';
  }
  function cityField(key, label) {
    var h = M.hint(S[key]);
    return '<label class="field" for="qz-' + key + '">' + esc(label) + '<input id="qz-' + key + '" data-field="' + key + '" data-city="1" type="text" list="qz-dl-' + key + '" autocomplete="off" maxlength="60" placeholder="Start typing a city" value="' + esc(S[key]) + '" aria-describedby="qz-hint-' + key + '">' +
      '<datalist id="qz-dl-' + key + '"></datalist><span class="hint ' + h.cls + '" id="qz-hint-' + key + '">' + esc(h.text) + '</span></label>';
  }
  function trio() { return '<div class="qz-trio" aria-hidden="true"><i class="p1"></i><i class="p2"></i><i class="p3"></i></div>'; }
  function isDate(iso) { return /^\d{4}-\d{2}-\d{2}$/.test(iso || '') && !isNaN(utcDay(iso)) && +iso.slice(0, 4) >= 1900; }
  function showErr(t) { var e = $('qz-err'); if (e) { e.textContent = t; e.hidden = false; } return false; }

  /* ---------- the screens ---------- */
  var SCREENS = {
    intro: { cls: 'qz-intro', html: function () {
      return trio() + '<div class="eyebrow">The moon quiz</div>' + h1('Find the three moons that tell your story') +
        '<p class="qz-sub">Your birth moon, theirs, and the moon that rose the night you met. ' + (S.length === 'long' ? 'Takes about two minutes.' : 'Takes 60 seconds.') + ' Free.</p>' +
        '<div><button type="button" class="btn gold" data-act="next">Find our moons →</button></div><p class="small">No sign-up needed to see your moons.</p>';
    } },
    q1: { html: function () {
      return h1('First, the fun part. What do you love most about your story?') +
        opts('love', [['met', 'How we met'], ['far', 'How far we’ve come'], ['different', 'How different we are'], ['found', 'That we found each other at all']]);
    }, react: 'Good answer. Let’s find the moons behind it.' },
    q2: { html: function () {
      return h1('Do you remember what the moon looked like the night you met?') +
        opts('remember', [['yes', 'Yes, I’ll never forget it'], ['no', 'No idea'], ['wish', 'I wish I did']]);
    }, react: 'In a minute, you’ll know exactly.' },
    q3: { html: function () {
      return h1('Who are your moons for?') + opts('path', [['a', 'My partner (it’s a gift)'], ['b', 'Us, for our home'], ['c', 'A couple I love (a gift for them)']]);
    } },
    b1: { cls: 'qz-bridge', html: function () {
      var t = { a: ['Good choice. A gift made from their own sky is hard to forget.', 'A few quick details, then we’ll start finding your moons.'],
        b: ['Something just for the two of you. Even better.', 'Most art on a wall is about someone else. This one will be about you.'],
        c: ['What a thoughtful thing to give.', 'A few quick details about them, then we’ll find their moons.'] }[S.path || 'a'];
      return trio() + h1(t[0]) + '<p class="qz-sub">' + t[1] + '</p>' + cont('Keep going →');
    } },
    q4: { html: function () {
      return h1('What’s the occasion?') + opts('occasion', [['anniversary', 'Anniversary'], ['birthday', 'Birthday'], ['valentines', 'Valentine’s Day'], ['wedding', 'Wedding or engagement'], ['christmas', 'Christmas or the holidays'], ['just', 'Just because']]);
    }, chose: function (val, prev) {
      if (val === prev) return;
      var y = new Date().getFullYear(), pick = function (md) { var d = y + '-' + md; return d >= TODAY ? d : (y + 1) + '-' + md; };
      S.occasionDate = val === 'christmas' ? pick('12-25') : val === 'valentines' ? pick('02-14') : '';
    } },
    q5: { html: function () {
      return h1('When is it?') + reason('So we can tell you the last day to order for it to arrive in time.') +
        '<div class="fields">' + dateField('occasionDate', 'Date', TODAY, '2100-12-31') + '</div>' + err() +
        '<div class="qz-actions"><button type="button" class="btn gold" data-act="next">Continue →</button><button type="button" class="qz-link" data-act="unsure">Not sure yet</button></div>';
    }, check: function () {
      if (!isDate(S.occasionDate)) return showErr('Pick a date, or tap “Not sure yet”.');
      if (S.occasionDate < TODAY) return showErr('Pick a date that’s still to come, or tap “Not sure yet”.');
      return true;
    } },
    q6: { html: function () {
      var c = S.path === 'c';
      return h1(c ? 'What are their first names?' : 'What are your first names?') +
        '<div class="fields">' + textField('n1', c ? 'One of them' : 'Your first name', 20, c ? '' : 'given-name') + textField('n2', c ? 'The other' : 'Your partner’s first name', 20) + '</div>' +
        reason(c ? 'They’ll go on their print exactly as you type them.' : 'They’ll go on your print exactly as you type them.') + err() + cont();
    }, check: function () {
      if (!S.n1.trim() || !S.n2.trim()) return showErr('Please add both first names.');
      return true;
    } },
    b2: { cls: 'qz-bridge', label: 'Halfway there', html: function () {
      return '<div class="qz-names">' + esc(S.n1.trim()) + ' &amp; ' + esc(S.n2.trim()) + '</div>' + h1('That already looks good on a print.') +
        '<p class="qz-sub">Next come the dates. This is where ' + v('{your}') + ' moons come from.</p>' + cont('Keep going →');
    } },
    q7a: { html: function () {
      return h1(S.path === 'c' ? 'When and where was ' + esc(name(1)) + ' born?' : 'When and where were you born?') +
        '<div class="fields">' + dateField('a', 'Birthday', '1900-01-01', TODAY) + cityField('pa', 'Where') + '</div>' +
        reason('The date is all we need. No birth time required.') + err() + cont();
    }, check: function () { return birthCheck('a', 'pa'); } },
    q7b: { html: function () {
      return h1('When and where was ' + esc(name(2)) + ' born?') +
        '<div class="fields">' + dateField('b', 'Birthday', '1900-01-01', TODAY) + cityField('pb', 'Where') + '</div>' + err() + cont();
    }, check: function () { return birthCheck('b', 'pb'); } },
    q8: { html: function () {
      return h1(S.path === 'c' ? 'When and where did they meet?' : 'When and where did you two meet?') +
        '<div class="fields">' + dateField('c', 'The night ' + v('{you}') + ' met', '1900-01-01', TODAY) + cityField('city', 'Where') + '</div>' +
        reason('Not sure of the exact night? Plenty of couples use their first date instead.') + err() + cont();
    }, check: function () {
      if (!isDate(S.c) || S.c > TODAY) return showErr('Please add the date ' + v('{you}') + ' met.');
      if (S.c < S.a || S.c < S.b) return showErr('The night ' + v('{you}') + ' met should come after both birthdays.');
      if (!S.city.trim()) return showErr('Please add the city where ' + v('{you}') + ' met, so the moon matches its sky.');
      return true;
    } },
    b3: { cls: 'qz-bridge', label: 'Almost there', html: function () {
      var more = questionsAfter('b3');
      return '<div class="frame qz-teaser"><div class="print" id="qz-teaser" aria-label="Your print, with the moons still hidden"></div></div>' +
        h1('We’ve found all three of ' + v('{your}') + ' moons.') +
        '<p class="qz-sub">' + (more ? 'Before we show you, a few quick questions so your result fits you, not just your dates.' : 'Ready to see them?') + '</p>' +
        cont(more ? 'Keep going →' : 'Show ' + (S.path === 'c' ? 'their' : 'our') + ' moons →');
    }, after: function () { M.renderPrint($('qz-teaser'), M.build(fields()), S.theme, S.words, false, 'qt'); } },
    q9: { html: function () {
      if (S.path === 'b') return h1('Which sounds most like your home?') + opts('tend', [['bare', 'Our walls are mostly bare'], ['nothing', 'Our walls say nothing about us'], ['photos', 'We have photos, but nothing that tells our story'], ['love', 'We love our space as it is']]);
      return h1('Which of these sounds most like you?') + opts('tend', [['last', 'I tend to leave gifts to the last minute'], ['overthink', 'I tend to overthink gifts until nothing feels right'], ['same', 'I tend to end up buying the same kind of thing'], ['good', 'Honestly, I’m pretty good at gifts']]);
    } },
    q10: { html: function () {
      return h1('How much do you agree?') + '<p class="qz-quote">“I feel like most gifts get forgotten within a few months.”</p>' +
        opts('agree', [['strong', 'Strongly agree'], ['agree', 'Agree'], ['unsure', 'Not sure'], ['disagree', 'Disagree']]);
    } },
    q11: { html: function () {
      var list = S.path === 'b'
        ? [['forget', 'That we forget the little details of how it started'], ['anyones', 'That our home feels like anyone’s home'], ['blur', 'That the years blur together'], ['other', 'Something else']]
        : [['drawer', 'That it ends up in a drawer'], ['anyone', 'That it looks like something anyone could buy'], ['feel', 'That it doesn’t say what I actually feel'], ['late', 'That it arrives too late'], ['other', 'Something else']];
      return h1('The thing I’d hate most is…') + reason('We ask so we can help you avoid it.') + opts('hate', list) +
        '<div class="qz-other" id="qz-other"' + (S.hate === 'other' ? '' : ' hidden') + '>' + textField('hateOther', 'In your own words (optional)', 80) +
        '<div class="qz-actions"><button type="button" class="btn gold" data-act="next">Continue →</button></div></div>';
    } },
    q12: { html: function () {
      var c = S.path === 'c';
      return '<p class="qz-quote qz-quote-lg" tabindex="-1">' + (c ? '“Their story is something they’ll want to keep forever.”' : '“Our story is something I never want us to forget.”') + '</p>' +
        opts('story', c ? [['def', 'Definitely'], ['prob', 'Probably'], ['hope', 'I hope so']] : [['completely', 'Completely'], ['yes', 'Yes'], ['now', 'I hadn’t thought about it until now']]);
    }, react: function () { return S.path === 'c' ? 'That’s exactly what their moons are for.' : 'That’s exactly what your moons are for.'; } },
    loading: { cls: 'qz-loading', html: function () {
      var c = S.path === 'c', lines = [
        'Finding ' + name(1) + '’s birth moon…', 'Finding ' + name(2) + '’s birth moon…',
        'Rewinding the sky to ' + new Date(utcDay(S.c)).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' }) + '…',
        'Counting ' + (c ? 'their' : 'your') + ' full moons together…'];
      return '<div class="qz-orbit" aria-hidden="true"></div><h1 tabindex="-1" class="sr-only">Finding ' + (c ? 'their' : 'your') + ' moons</h1><ul class="qz-lines">' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
    }, after: function () {
      var items = document.querySelectorAll('.qz-lines li');
      items.forEach(function (li, i) { later(function () { li.classList.add('on'); }, 150 + i * 850); });
      later(function () { next('replace'); }, 150 + items.length * 850 + 500);
    } },
    email: { html: function () {
      return h1('Your moons are ready.') +
        '<p class="qz-sub">Where should we send them? We’ll email you ' + v('{your}') + ' three moons and a link back to the design, so you can pick up where you left off.</p>' +
        '<form id="qz-email-form" class="qz-email" novalidate><div class="save-row"><label class="sr-only" for="qz-email">Your email</label><input id="qz-email" type="email" autocomplete="email" placeholder="Your email" required><button type="submit" class="btn gold" id="qz-email-btn">' + (S.path === 'c' ? 'Show their moons →' : 'Show our moons →') + '</button></div>' +
        '<label class="save-consent"><input type="checkbox" id="qz-consent"> Also send me gift ideas and shipping deadlines from Our Moons. Unsubscribe anytime.</label>' +
        '<p class="small save-msg" id="qz-email-msg" aria-live="polite"></p></form>' +
        '<div><button type="button" class="qz-link" data-act="skip-email">Just show me</button></div>';
    }, after: function () {
      $('qz-email-form').addEventListener('submit', function (e) {
        e.preventDefault();
        var email = $('qz-email').value.trim(), btn = $('qz-email-btn'), msg = $('qz-email-msg');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'Please check your email address.'; msg.className = 'small save-msg warn'; return; }
        btn.disabled = true; msg.textContent = 'Sending…'; msg.className = 'small save-msg';
        fetch('/api/save-design', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, fields: fields(), theme: S.theme, consent: $('qz-consent').checked, miles: M.usesMiles(), page: '/for-us' }) })
          .then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); })
          .then(function (res) {
            if (!res.ok) throw new Error(res.j && res.j.error);
            S.lead = res.j.lead || null; S.emailDone = true; save();
            if (window.omStage) window.omStage('save_design');
            var done = function () { if (window.omTrack) window.omTrack('Lead', { content_name: 'Moon quiz' }); next('replace'); };
            (window.omIdentify ? window.omIdentify(email) : Promise.resolve()).then(done, done);
          })
          .catch(function () { btn.disabled = false; msg.textContent = 'Sorry, we couldn’t send that. You can still see your moons below.'; msg.className = 'small save-msg warn'; });
      });
    } },
    result: { cls: 'qz-wide', html: resultHTML, after: resultAfter }
  };

  function birthCheck(dk, ck) {
    if (!isDate(S[dk]) || S[dk] > TODAY) return showErr('Please add the birthday.');
    if (!S[ck].trim()) return showErr('Please add the city, so the moon matches its sky.');
    return true;
  }

  /* ---------- the result ---------- */
  function orderBy() {
    if (!S.occasionDate || !S.occasion || S.occasion === 'just') return '';
    var occ = localDay(S.occasionDate), now = localDay(TODAY);
    if (!occ || occ < now) return '';
    var by = new Date(occ.getTime()); by.setDate(by.getDate() - 21);
    var h = cfg.holiday;
    var xmas = S.occasion === 'christmas' && h && h.cutoff && S.occasionDate.slice(5) === '12-25' && h.day === S.occasionDate;
    if (xmas) by = localDay(h.cutoff);
    if (xmas && now > by && h.expressCutoff && now <= localDay(h.expressCutoff)) return '<strong>Still time for Christmas.</strong> Choose Express shipping at checkout by ' + esc(fmtDay(localDay(h.expressCutoff))) + ' and it’s made and delivered before Christmas.';
    var label = { anniversary: v('{your} anniversary'), birthday: 'the birthday', valentines: 'Valentine’s Day', wedding: v('{your} big day'), christmas: 'Christmas' }[S.occasion];
    if (now <= by) return '<strong>For ' + esc(label) + ' on ' + esc(fmtDay(occ)) + ', order by ' + esc(fmtDay(by)) + '.</strong> Prints arrive 4–12 days after you order, or 4–7 days with Express shipping.';
    return '<strong>' + esc(cap(label)) + ' is close.</strong> Your moon reading PDF is ready the moment you order, so you’ll have something beautiful to give on the day, and the print follows.';
  }
  function resultHTML() {
    var b = M.build(fields()), r = analyse(b), T = TYPES[r.type], c = S.path === 'c', mt = moonsTogether();
    var comfort = S.path === 'a' ? esc(name(1)) + ', if finding a gift that actually says something feels hard, you’re in good company. Here’s what the sky has been keeping for you.'
      : S.path === 'b' ? esc(name(1)) + ', here’s what the sky has been keeping for you two.'
      : 'Here’s what the sky has been keeping for ' + esc(name(1)) + ' and ' + esc(name(2)) + '.';
    var rarity = r.type === 'aligned' ? 'Only about 1 in ' + r.rarity + ' couples line up like this.' : 'About 1 in ' + r.rarity + ' couples share ' + v('{your}') + ' moons.';
    var metDate = new Date(utcDay(S.c)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    var measure = mt.n ? 'Since ' + metDate + ', ' + mt.n.toLocaleString('en-US') + ' full moon' + (mt.n === 1 ? ' has' : 's have') + ' risen over ' + v('{you2}') + '.'
      : mt.next ? v('{Your}') + ' first full moon together rises on ' + mt.next.toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) + '.' : '';
    var metText = v(MET[r.group]) + (r.group === 'waxing' && mt.n ? ' ' + mt.n.toLocaleString('en-US') + ' full moons later, ' + v('{you}') + ' have proved it.' : '');
    var person = function (m, n) { return '<div class="qz-person"><div class="qz-person-h"><strong>' + esc(name(n)) + '</strong> · born under ' + (/^[aeiou]/.test(m.name) ? 'an ' : 'a ') + esc(m.name) + '</div><p>' + esc(cap(M.TRAIT[m.idx])) + '.</p></div>'; };
    var badKey = S.path === 'b' ? 'home' : (BAD[S.hate] ? S.hate : 'drawer');
    var rec = REC[S.path || 'a'], sel = C.normalise({ format: 'framed', size: rec[0] }), z = C.sizes[rec[0]];
    var ob = orderBy();
    var canShare = !!navigator.share;
    return '<div class="qz-result">' +
      '<div class="preview-col qz-preview"><div class="frame"><div class="print" id="qz-print" aria-label="Preview of ' + v('{your}') + ' print"></div></div>' +
      '<p class="preview-caption">Born under ' + (/^[aeiou]/.test(b.A.name) ? 'an ' : 'a ') + esc(b.A.name) + ' and ' + (/^[aeiou]/.test(b.B.name) ? 'an ' : 'a ') + esc(b.B.name) + '. Met under ' + (/^[aeiou]/.test(b.C.name) ? 'an ' : 'a ') + esc(b.C.name) + '.</p></div>' +
      '<div class="qz-res-copy">' +
      '<p class="qz-comfort">' + comfort + '</p>' +
      '<div class="qz-headline"><div class="eyebrow">' + (c ? 'Their' : 'Your') + ' couple type</div><h1 class="qz-type" tabindex="-1">' + (c ? 'They’re ' : 'You’re ') + esc(T.name) + '.</h1><p class="qz-rarity">' + rarity + '</p></div>' +
      (measure ? '<p class="qz-measure">' + esc(measure) + '</p>' : '') +
      '<section class="qz-block"><p>' + esc(v(T.meaning)) + '</p><p><strong>The tension:</strong> ' + esc(v(T.tension)) + '</p><p><strong>' + esc(v('{Your}')) + ' print</strong> ' + esc(v(T.print)) + '</p></section>' +
      '<section class="qz-block"><h2>' + esc(v('{Your}')) + ' birth moons</h2>' + person(b.A, 1) + person(b.B, 2) + '</section>' +
      '<section class="qz-block"><h2>The night ' + esc(v('{you}')) + ' met</h2><p>' + esc(metText) + '</p></section>' +
      '<section class="qz-block qz-news"><p><strong>Here’s the bad news:</strong> ' + esc(BAD[badKey]) + '</p><p><strong>Here’s the good news:</strong> ' + esc(v('{your} moons have been in the sky all along. {Your} names, {your} dates, {your} sky. This print could only ever be {yours}. We just put it on paper.')) + '</p></section>' +
      '<section class="qz-block qz-make"><h2>Make it ' + esc(v('{yours}')) + '</h2>' +
      '<div class="qz-swatch-row"><div class="small" style="color:var(--on-dark)">Colour · <span id="qz-theme-name" style="color:var(--moon)"></span></div><div class="swatches" id="qz-swatches">' +
      '<button type="button" data-theme="midnight" aria-label="Midnight" style="background:#1E2A4A"></button><button type="button" data-theme="ivory" aria-label="Ivory" style="background:#F3EBDD"></button><button type="button" data-theme="dusk" aria-label="Dusk" style="background:#3B2F4A"></button></div></div>' +
      '<label class="field" for="qz-words">' + (c ? 'Their words' : 'Your words') + '<input id="qz-words" type="text" maxlength="40" value="' + esc(S.words) + '"><span class="hint" id="qz-words-left"></span></label>' +
      '<div class="qz-rec"><div class="qz-rec-t">' + esc(rec[1]) + '</div><div class="small">' + esc(C.formats.framed.name + ' · ' + z.name + ', ' + z.cm + ' · ' + C.money(C.printPrice(sel))) + '. You can change it on the next step.</div></div>' +
      (ob ? '<p class="holiday-note">' + ob + '</p>' : '') +
      '<div class="qz-actions"><button type="button" class="btn gold" data-act="buy">Choose size &amp; frame →</button></div>' +
      '<ul class="mini-promise"><li>Free reprint if it arrives damaged or with a mistake on our side</li><li>12 hours after ordering to fix a typo, free</li><li>A gift from us: ' + (c ? 'their' : 'your') + ' moon reading, ready the moment you order</li></ul>' +
      '</section>' +
      '<section class="qz-block qz-sharebox"><h2>' + (c ? 'Share with friends' : 'Share your moons') + '</h2>' +
      '<p>' + (S.path === 'a' ? 'Keeping it a surprise? Save your card now and share it after the day.' : 'A card with ' + v('{your}') + ' moons, ' + v('{your}') + ' couple type and how rare it is, sized for stories.') + '</p>' +
      '<div class="qz-actions">' + (canShare && S.path !== 'a' ? '<button type="button" class="btn ghost-dark" data-act="share">' + (c ? 'Share with friends' : 'Share our moons') + '</button>' : '') +
      '<button type="button" class="btn ghost-dark" data-act="save-card">Save image</button></div><p class="small" id="qz-share-msg" aria-live="polite"></p></section>' +
      '<p class="small qz-restart"><button type="button" class="qz-link" data-act="restart">Start the quiz again</button></p>' +
      '</div></div>';
  }
  var viewed = false;
  function paintResult() {
    M.renderPrint($('qz-print'), M.build(fields()), S.theme, S.words, true, 'qr');
    $('qz-theme-name').textContent = M.THEMES[S.theme].name;
    document.querySelectorAll('#qz-swatches button').forEach(function (btn) { btn.setAttribute('aria-pressed', String(btn.dataset.theme === S.theme)); });
    $('qz-words-left').textContent = (40 - String(S.words || '').length) + ' characters left';
  }
  function resultAfter() {
    paintResult();
    if (!viewed && window.omTrack) { viewed = true; window.omTrack('ViewContent', { content_name: 'Moon quiz result' }); }
  }

  /* ---------- the share card: 1080 × 1920, the real print plus the couple type ---------- */
  var FONTS = [
    ['Cormorant Garamond', 'normal', 500, '/assets/fonts/cormorant-garamond-latin-500-normal.woff2'],
    ['Cormorant Garamond', 'italic', 500, '/assets/fonts/cormorant-garamond-latin-500-italic.woff2'],
    ['Jost', 'normal', 400, '/assets/fonts/jost-latin-400-normal.woff2'],
    ['Jost', 'normal', 500, '/assets/fonts/jost-latin-500-normal.woff2']
  ];
  function toDataUrl(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(url); return r.blob(); })
      .then(function (bl) { return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsDataURL(bl); }); });
  }
  function loadImg(src) { return new Promise(function (res, rej) { var i = new Image(); i.onload = function () { setTimeout(function () { res(i); }, 120); }; i.onerror = rej; i.src = src; }); }
  function printImage(b) {
    return Promise.all([toDataUrl('/assets/img/moon.webp')].concat(FONTS.map(function (f) { return toDataUrl(f[3]); }))).then(function (r) {
      var css = FONTS.map(function (f, i) { return '@font-face{font-family:"' + f[0] + '";font-style:' + f[1] + ';font-weight:' + f[2] + ';src:url(' + r[i + 1] + ') format("woff2");}'; }).join('');
      var svg = M.printSVG(b, { width: 1000, height: 1250, theme: S.theme, words: S.words, idp: 'sc', revealed: true, miles: M.usesMiles(), tex: r[0] });
      svg = svg.replace(/^<svg([^>]*)>/, '<svg$1><style>' + css + '</style>');
      return loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg));
    });
  }
  function fitFont(x, text, weight, size, family, maxW) {
    do { x.font = weight + ' ' + size + 'px "' + family + '"'; size -= 2; } while (x.measureText(text).width > maxW && size > 12);
  }
  function makeCard() {
    var b = M.build(fields()), r = analyse(b), mt = moonsTogether(), th = M.PRINT_THEMES[S.theme] || M.PRINT_THEMES.midnight, frame = M.THEMES[S.theme].frame;
    var fontsReady = document.fonts ? Promise.all([document.fonts.load('500 60px "Cormorant Garamond"'), document.fonts.load('400 30px "Jost"'), document.fonts.load('500 30px "Jost"')]) : Promise.resolve();
    return Promise.all([printImage(b), fontsReady]).then(function (res) {
      var img = res[0], cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920;
      var x = cv.getContext('2d');
      var g = x.createRadialGradient(540, 760, 40, 540, 860, 1250); g.addColorStop(0, th.glow); g.addColorStop(1, th.bg);
      x.fillStyle = g; x.fillRect(0, 0, 1080, 1920);
      var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
      x.fillStyle = th.star;
      for (var i = 0; i < 260; i++) { x.globalAlpha = (0.2 + rnd() * 0.6) * (th.dark ? 1 : 0.5); x.beginPath(); x.arc(rnd() * 1080, rnd() * 1920, 0.6 + Math.pow(rnd(), 3) * 2.2, 0, Math.PI * 2); x.fill(); }
      x.globalAlpha = 1; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
      if ('letterSpacing' in x) x.letterSpacing = '8px';
      var names = (b.n1 + ' & ' + b.n2).toUpperCase();
      x.fillStyle = th.gold; fitFont(x, names, 500, 52, 'Cormorant Garamond', 960); x.fillText(names, 540, 190);
      var fw = 740, fh = 925, fx = (1080 - fw) / 2, fy = 270;
      x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(fx - 14, fy - 6, fw + 44, fh + 50);
      x.fillStyle = frame; x.fillRect(fx - 22, fy - 22, fw + 44, fh + 44);
      x.drawImage(img, fx, fy, fw, fh);
      if ('letterSpacing' in x) x.letterSpacing = '0px';
      x.fillStyle = th.text; fitFont(x, TYPES[r.type].name, 500, 96, 'Cormorant Garamond', 960); x.fillText(TYPES[r.type].name, 540, 1370);
      var line = 'About 1 in ' + r.rarity + ' couples share ' + (S.path === 'c' ? 'their' : 'our') + ' moons';
      x.fillStyle = th.gold; fitFont(x, line, 400, 40, 'Jost', 960); x.fillText(line, 540, 1450);
      if (mt.n) { var fm = mt.n.toLocaleString('en-US') + ' full moon' + (mt.n === 1 ? '' : 's') + ' together'; x.fillStyle = th.muted; fitFont(x, fm, 400, 34, 'Jost', 960); x.fillText(fm, 540, 1512); }
      if ('letterSpacing' in x) x.letterSpacing = '6px';
      x.fillStyle = th.muted; x.font = '500 28px "Jost"'; x.fillText('FIND YOURS AT OURMOONSCO.COM', 540, 1810);
      return new Promise(function (res2) { cv.toBlob(res2, 'image/png'); });
    });
  }
  function caption() {
    var r = analyse(M.build(fields()));
    return (S.path === 'c' ? 'They’re ' : 'We’re ') + TYPES[r.type].name + '. About 1 in ' + r.rarity + ' couples. Find your moons at ourmoonsco.com/quiz';
  }
  function download(blob) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'our-moons.png';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }
  function shareCard(mode) {
    var msg = $('qz-share-msg'); msg.textContent = 'Making your card…';
    makeCard().then(function (blob) {
      if (!blob) throw new Error('no image');
      var file = new File([blob], 'our-moons.png', { type: 'image/png' });
      if (mode === 'share' && navigator.canShare && navigator.canShare({ files: [file] })) {
        return navigator.share({ files: [file], text: caption() }).then(function () { msg.textContent = ''; })
          .catch(function (e) { if (e && e.name === 'AbortError') { msg.textContent = ''; return; } download(blob); msg.textContent = 'Saved as our-moons.png.'; });
      }
      download(blob); msg.textContent = 'Saved as our-moons.png.';
    }).catch(function () { msg.textContent = 'Sorry, we couldn’t make the card on this device. A screenshot of the print works too.'; });
  }

  /* ---------- navigation ---------- */
  var timers = [];
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; busy = false; }
  var busy = false;
  function go(id, mode) {
    clearTimers();
    S.screen = id; save(); render();
    if (mode === 'replace') history.replaceState({ qz: id }, '', location.pathname + location.search);
    else if (mode !== 'none') history.pushState({ qz: id }, '', location.pathname + location.search);
  }
  function next(mode) { var f = flow(), i = f.indexOf(S.screen); go(f[Math.min(f.length - 1, i + 1)], mode); }
  function prevQuestion(id) { var f = flow(), i = f.indexOf(id); while (i > 0 && /^(loading|email)$/.test(f[i])) i--; return f[i] || 'intro'; }

  function render() {
    var id = S.screen, scr = SCREENS[id];
    if (!scr || (id !== 'intro' && !S.path && ORDER.indexOf(id) > ORDER.indexOf('q3'))) { S.screen = id = 'intro'; scr = SCREENS.intro; }
    var f = flow(), steps = f.slice(1, f.indexOf('loading')), pos = steps.indexOf(id);
    var showTop = pos >= 0;
    $('qz-top').hidden = !showTop;
    if (showTop) {
      $('qz-bar').style.width = Math.round((pos + 1) / (steps.length + 1) * 100) + '%';
      $('qz-count').textContent = scr.label || '';
    }
    var box = $('qz-screen');
    box.className = 'qz-screen ' + (scr.cls || 'qz-q');
    box.innerHTML = scr.html();
    if (scr.after) scr.after();
    if (window.omStage) window.omStage('qz_' + id);
    if (id === 'result' && window.omStage) window.omStage('moons');
    paintStars();
    var head = box.querySelector('[tabindex="-1"]');
    if (head) head.focus({ preventScroll: true });
    var top = $('main').getBoundingClientRect().top;
    if (top < 0) window.scrollTo({ top: window.scrollY + top, behavior: 'auto' });
  }

  function onClick(e) {
    var t = e.target.closest('button'); if (!t) return;
    var id = S.screen, scr = SCREENS[id];
    if (t.classList.contains('qz-opt')) {
      if (busy) return;
      var key = t.dataset.key, val = t.dataset.val, prev = S[key];
      S[key] = val; save();
      t.parentNode.querySelectorAll('.qz-opt').forEach(function (b) { b.setAttribute('aria-pressed', String(b === t)); });
      if (scr.chose) { scr.chose(val, prev); save(); }
      if (key === 'hate' && val === 'other') { $('qz-other').hidden = false; $('qz-hateOther').focus(); return; }
      if (key === 'hate') { var o = $('qz-other'); if (o) o.hidden = true; }
      var react = typeof scr.react === 'function' ? scr.react() : scr.react;
      busy = true;
      if (react) { $('qz-react').textContent = react; later(function () { next(); }, 1300); }
      else later(function () { next(); }, 260);
      return;
    }
    var act = t.dataset.act;
    if (act === 'next') { if (!scr.check || scr.check()) next(); }
    else if (act === 'unsure') { S.occasionDate = ''; save(); next(); }
    else if (act === 'skip-email') next('replace');
    else if (act === 'buy') {
      M.saveDesign({ fields: fields(), theme: S.theme, savedAt: Date.now(), lead: S.lead || null, partner: 'Your partner', page: '/for-us' });
      try { localStorage.setItem('om_selection_v1', JSON.stringify(C.normalise({ format: 'framed', size: REC[S.path || 'a'][0] }))); } catch (err) {}
      if (window.omTrack) window.omTrack('AddToCart', { content_name: 'Three Moons print' });
      if (window.omStage) window.omStage('continue');
      window.location.href = '/customize';
    }
    else if (act === 'share' || act === 'save-card') shareCard(act === 'share' ? 'share' : 'save');
    else if (act === 'restart') { var keep = S.length; try { sessionStorage.removeItem(KEY); } catch (err) {} location.href = location.pathname + (keep !== 'long' ? '?length=' + keep : ''); }
    else if (t.dataset.theme) { S.theme = t.dataset.theme; save(); paintResult(); }
  }
  var paintTimer = null;
  function onInput(e) {
    var t = e.target;
    if (t.id === 'qz-words') { S.words = t.value; save(); clearTimeout(paintTimer); paintTimer = setTimeout(paintResult, 120); return; }
    var k = t.dataset && t.dataset.field; if (!k) return;
    S[k] = t.value; save();
    var er = $('qz-err'); if (er) er.hidden = true;
    if (t.dataset.city) {
      var h = M.hint(t.value), hel = $('qz-hint-' + k); hel.textContent = h.text; hel.className = 'hint ' + h.cls;
      $('qz-dl-' + k).innerHTML = M.suggest(t.value).map(function (s) { return '<option value="' + esc(s) + '"></option>'; }).join('');
    }
  }
  function onKey(e) {
    if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || e.target.type === 'email' || e.target.id === 'qz-words') return;
    var b = $('qz-screen').querySelector('[data-act="next"]'); if (b) { e.preventDefault(); b.click(); }
  }

  /* ---------- the starry background ---------- */
  var lastSky = '';
  function paintStars() {
    var sky = $('qz-stars'), box = $('main').getBoundingClientRect(), w = Math.round(box.width), h = Math.round(box.height);
    if (!w || !h || lastSky === w + 'x' + Math.round(h / 200)) return;
    lastSky = w + 'x' + Math.round(h / 200);
    sky.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
    var seed = 11, d = '', d2 = '';
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function dot(r) { var cx = (rnd() * w).toFixed(1), cy = (rnd() * h).toFixed(1); return 'M' + cx + ' ' + cy + 'm-' + r + ' 0a' + r + ' ' + r + ' 0 1 0 ' + 2 * r + ' 0a' + r + ' ' + r + ' 0 1 0 -' + 2 * r + ' 0'; }
    for (var i = 0, n = Math.round(w * h / 6500); i < n; i++) d += dot((0.6 + rnd() * 0.5).toFixed(2));
    for (var j = 0, m = Math.round(w * h / 45000); j < m; j++) d2 += dot((1.1 + rnd() * 0.6).toFixed(2));
    sky.innerHTML = '<path d="' + d + '" fill="#F3EBDD" opacity=".3"/><path d="' + d2 + '" fill="#F3EBDD" opacity=".6"/>';
  }

  function init() {
    var box = $('qz-screen');
    box.addEventListener('click', onClick);
    box.addEventListener('input', onInput);
    box.addEventListener('keydown', onKey);
    $('qz-back').addEventListener('click', function () { history.back(); });
    window.addEventListener('popstate', function (e) {
      var id = (e.state && e.state.qz) || 'intro';
      if (id === 'loading' || (id === 'email' && S.emailDone)) { go(prevQuestion(id), 'replace'); return; }
      go(id, 'none');
    });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(paintStars, 200); });
    if (S.screen === 'loading') S.screen = 'result';
    history.replaceState({ qz: S.screen }, '', location.pathname + location.search);
    render();
  }
  function start() { if (window.Astronomy && window.OM_CITIES) init(); else window.addEventListener('load', init, { once: true }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
