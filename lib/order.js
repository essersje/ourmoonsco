// Turns a Stripe Checkout session into the order details the renderer and Gelato need.
const C = require('../assets/js/catalog.js');

function orderFromSession(session) {
  const m = session.metadata || {};
  const sel = C.normalise({ format: m.format, size: m.size, frame: m.frame || null, paper: m.paper || null, depth: m.depth || null });
  const t = (v) => (v && v !== 'unknown' ? v : '');
  return Object.assign(sel, {
    theme: C.themes[m.theme] ? m.theme : 'midnight',
    miles: m.units ? m.units === 'miles' : ['US', 'GB', 'LR', 'MM'].includes(((session.shipping_details || session.collected_information && session.collected_information.shipping_details || {}).address || {}).country),
    fields: {
      n1: m.name_1, a: m.birth_date_1, ta: t(m.birth_time_1), pa: m.birth_city_1,
      n2: m.name_2, b: m.birth_date_2, tb: t(m.birth_time_2), pb: m.birth_city_2,
      c: m.met_date, t: t(m.met_time) || '21:00', city: m.met_city, words: m.words
    }
  });
}

module.exports = { orderFromSession };
