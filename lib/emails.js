// The Our Moons emails: saved design, the story of the night they met, the deadline, and the order email.
const E = require('./email.js');
const moons = require('./moons.js');
const C = require('../assets/js/catalog.js');
const { esc, h1, p, small, kicker, button, layout, textOf } = E;

const cap = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const article = (w) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ');
const tidy = (t) => String(t || '').replace(/\s*Add a birth time to be sure\./g, '');
const longDate = (d) => d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'America/Toronto' });

function facts(fields, miles) {
  const b = moons.build(fields);
  const secs = moons.reading(fields, b);
  const stats = moons.statsLine(moons.stats(b, miles)).join(' · ');
  return { b, secs, stats, names: b.n1 + ' & ' + b.n2 };
}
const promise = () => small('Free reprint if it arrives damaged or with a mistake on our side · 12 hours to fix a typo after ordering · Your moon reading PDF, free with every print');

/* 1. Sent straight away when she saves her design. */
function saved({ fields, miles, link, image, holiday, unsubscribeUrl, origin }) {
  const { b, stats, names } = facts(fields, miles);
  const night = 'Met under ' + article(b.C.name) + b.C.name + (b.C.place ? ' in ' + esc(b.C.place) : '') + '.';
  const body = kicker('Saved for you') + h1('Your three moons, ' + esc(names)) +
    `<a href="${link}"><img src="${image}" width="500" alt="Your Three Moons print: ${esc(names)}" style="display:block;width:100%;max-width:500px;height:auto;border-radius:6px;margin:6px 0 20px"></a>` +
    p('Born under ' + article(b.A.name) + esc(b.A.name) + ' and ' + article(b.B.name) + esc(b.B.name) + '. ' + night) +
    (stats ? p(esc(stats) + '.', 'font-style:italic;color:#7A5B24') : '') +
    button(link, 'Choose your size &amp; frame →') +
    p('Every print comes with your full relationship moon reading as a designed PDF, ready the moment you order.') +
    (holiday && holiday.phase === 'before' ? p('<strong>Giving it for ' + esc(holiday.name) + '?</strong> Order by ' + longDate(holiday.cutoff) + ' for delivery in time.') : '') +
    (holiday && holiday.phase === 'express' ? p('<strong>Giving it for ' + esc(holiday.name) + '?</strong> Choose Express shipping by ' + longDate(holiday.expressCutoff) + ' for delivery in time.') : '') +
    small('This link opens your exact design, so there is nothing to type again.') + promise();
  const html = layout({ preheader: "Here's the design you made, saved for whenever you're ready.", body, unsubscribeUrl, origin });
  return { subject: 'Your three moons, ' + names, html, text: textOf(html) };
}

/* 2. A day later: the story of the night they met, from their reading. */
function story({ fields, miles, link, unsubscribeUrl, origin }) {
  const { b, secs } = facts(fields, miles);
  const where = b.C.place ? ' in ' + b.C.place : '';
  const body = kicker('The night it began') + h1(esc(b.C.date + where)) +
    p(esc(tidy(secs[4].p))) +
    kicker('How your moons meet') + p(esc(tidy(secs[2].p))) +
    p('Your full reading goes on: each of your moons, your Sun and Moon, and what your moons ask of you. It comes as a beautifully designed PDF with every print.') +
    button(link, 'See your print again →') + promise();
  const html = layout({ preheader: 'Here is what the moon was doing that night.', body, unsubscribeUrl, origin });
  return { subject: 'About the night you met' + where, html, text: textOf(html) };
}

/* 3. The nudge: a holiday deadline, the instant PDF after it, or a gentle reminder. */
function nudge({ fields, miles, link, holiday, sendAt, unsubscribeUrl, origin }) {
  const { names } = facts(fields, miles);
  let subject, head, lines;
  if (holiday && holiday.phase === 'before') {
    const hoursLeft = (holiday.cutoff - sendAt) / 36e5;
    subject = hoursLeft < 36 ? 'Last day to order for ' + holiday.name + ' delivery' : 'Order by ' + longDate(holiday.cutoff) + ' for ' + holiday.name;
    head = 'Order by ' + longDate(holiday.cutoff) + ' for ' + esc(holiday.name);
    lines = p('Every print is made to order and printed in the US. After ' + longDate(holiday.cutoff) + (holiday.expressCutoff ? ', choose Express shipping (until ' + longDate(holiday.expressCutoff) + ') to have it under the tree.' : ', we can’t promise it will be under the tree.')) +
      p('Your design for ' + esc(names) + ' is saved exactly as you left it.');
  } else if (holiday && holiday.phase === 'express') {
    subject = 'Still time for ' + holiday.name + ': choose Express by ' + longDate(holiday.expressCutoff);
    head = 'Still time for ' + esc(holiday.name);
    lines = p('Choose Express shipping at checkout by ' + longDate(holiday.expressCutoff) + ' and your print is made and delivered before ' + esc(holiday.name) + '.') +
      p('Your design for ' + esc(names) + ' is saved exactly as you left it.');
  } else if (holiday && holiday.phase === 'after') {
    subject = 'Still giving it for ' + holiday.name + '? Here’s how';
    head = 'It’s not too late for ' + esc(holiday.name);
    lines = p('Your moon reading PDF arrives the moment you order. Print the cover, slip it into a card, and tell them the print is on its way.') +
      p('Your design for ' + esc(names) + ' is saved exactly as you left it.');
  } else {
    subject = 'Your three moons are still here';
    head = 'Your three moons are still here';
    lines = p('Your design for ' + esc(names) + ' is saved exactly as you left it, whenever the moment feels right.');
  }
  const body = kicker('Your design is saved') + h1(head) + lines + button(link, 'Finish my print →') + promise();
  const html = layout({ preheader: 'Your design is saved, exactly as you left it.', body, unsubscribeUrl, origin });
  return { subject, html, text: textOf(html) };
}

/* After payment: the order and the moon reading PDF. */
function order({ order, readingUrl, origin, express }) {
  const { names } = facts(order.fields, false);
  const body = kicker('Thank you') + h1('Your moons are on their way, ' + esc(names)) +
    p('We’ve received your order: ' + esc(C.describe(order)) + (express ? '. It’s coming by Express shipping: made to order and usually at your door within about a week.' : '. It’s being printed in the US and will be delivered with tracking in ' + C.express.standardDays[order.format][0] + '–' + C.express.standardDays[order.format][1] + ' days from your order.')) +
    kicker('Your moon reading') + p('Your relationship moon reading is ready now, designed as a PDF to print or give.') +
    button(readingUrl + '&download=1', 'Download your moon reading (PDF)') +
    p('Spotted a typo in a name, date or city? Reply to this email within 12 hours of ordering and we’ll fix it before it’s printed.') +
    small('If anything arrives damaged or with a mistake on our side, we’ll reprint it free. Just reply with a photo.');
  const html = layout({ preheader: 'Your moon reading is ready to download.', body, origin });
  return { subject: 'Your moon reading is ready, ' + names, html, text: textOf(html) };
}

module.exports = { saved, story, nudge, order };
