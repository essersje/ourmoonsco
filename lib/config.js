// Reads the browser store settings (assets/js/config.js) on the server, so dates like the
// holiday deadline live in one place.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
let cfg = null;
module.exports = function config() {
  if (cfg) return cfg;
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'assets/js/config.js'), 'utf8'), { window });
  cfg = window.OM_CONFIG || {};
  return cfg;
};
// Holiday phase at a moment: { phase: 'before'|'after', cutoff: Date, day: Date, name } or null.
module.exports.holiday = function holiday(at) {
  const h = module.exports().holiday;
  if (!h) return null;
  const t = at || new Date();
  // Deadlines end at 23:59 in Montréal (UTC-5 in December).
  const end = (d) => new Date(d + 'T23:59:59-05:00');
  const cutoff = end(h.cutoff), day = end(h.day), express = h.expressCutoff ? end(h.expressCutoff) : null;
  if (t > day) return null;
  const phase = t <= cutoff ? 'before' : express && t <= express ? 'express' : 'after';
  return { phase, cutoff, expressCutoff: express, day, name: h.name };
};
