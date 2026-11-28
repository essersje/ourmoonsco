// Runs the exact same moon maths and reading as the website (assets/js/builder.js) on the server,
// so the printed file always matches what the customer saw.
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let api = null;
function load() {
  if (api) return api;
  const root = path.join(__dirname, '..');
  const document = {
    readyState: 'complete',
    getElementById: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  };
  const window = { Astronomy: require('astronomy-engine'), addEventListener: () => {} };
  const ctx = vm.createContext({ window, document, console, Intl, Date, Math, JSON, String, Number, Array, Object, RegExp, setTimeout, clearTimeout });
  vm.runInContext(fs.readFileSync(path.join(root, 'assets/js/vendor/cities.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'assets/js/builder.js'), 'utf8'), ctx);
  api = window.OMMoons;
  if (!api) throw new Error('Moon engine failed to load');
  return api;
}

module.exports = {
  build: (fields) => load().build(fields),
  reading: (fields, built) => load().reading(fields, built || load().build(fields)),
  first: (v, f) => load().first(v, f),
  stats: (built, miles) => load().stats(built, miles),
  printSVG: (built, opts) => load().printSVG(built, opts),
  statsLine: (st) => load().statsLine(st)
};
