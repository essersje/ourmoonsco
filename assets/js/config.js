/* Our Moons — store settings. Edit these, commit, and Vercel redeploys. */
window.OM_CONFIG = {
  brand: 'Our Moons',
  email: 'info@ourmoonsco.com',
  // Prices, sizes, frames and papers live in assets/js/catalog.js.
  // Meta (Facebook/Instagram) Pixel ID. Loads only after a visitor accepts marketing cookies.
  metaPixelId: '',
  // TikTok Pixel ID. Loads only after a visitor accepts marketing cookies.
  tiktokPixelId: 'DCDT2P3C77U8HJIRSF70',
  // Holiday shipping deadlines. Before `cutoff` the site says "order by …" (standard US shipping).
  // Between `cutoff` and `expressCutoff` it says "choose Express shipping (US) by …". After that, until `day`,
  // it promotes the instant moon reading PDF. Check Gelato's US express delivery dates and adjust.
  // Set to null to switch the holiday messages off; remove expressCutoff to skip the Express phase.
  holiday: { name: 'Christmas', cutoff: '2026-12-12', expressCutoff: '2026-12-15', day: '2026-12-25' }
};
