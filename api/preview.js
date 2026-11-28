// A small PNG of a saved design, for emails. /api/preview?d=<design>&sig=<signature>
const stripe = require('../lib/stripe.js');
const lead = require('../lib/lead.js');
const render = require('../lib/render.js');

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const d = url.searchParams.get('d'), sig = url.searchParams.get('sig');
  if (!d || d.length > 3000 || !stripe.verify('preview:' + d, sig)) return res.status(404).send('Not found');
  const design = lead.decodeDesign(d);
  if (!design) return res.status(404).send('Not found');
  try {
    const svg = render.printSVG({ format: 'poster', size: 'm', theme: design.theme, fields: design.fields });
    const png = render.toPNG(svg, 1000);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    return res.status(200).send(png);
  } catch (e) {
    console.error('preview error', e && e.message);
    return res.status(500).send('Could not render');
  }
};
