/* Our Moons — store settings. Edit these, commit, and Vercel redeploys. */
window.OM_CONFIG = {
  brand: 'Our Moons',
  email: 'info@ourmoonsco.com',
  // Prices, sizes, frames and papers live in assets/js/catalog.js.
  // Meta (Facebook/Instagram) Pixel ID. Loads only after a visitor accepts marketing cookies.
  metaPixelId: '',
  // Holiday shipping deadline. Before `cutoff` the site says "order by …"; from the day after until `day`
  // it promotes the instant moon reading PDF instead. Check Gelato's holiday cut-offs and adjust.
  // Set to null to switch the holiday messages off.
  holiday: { name: 'Christmas', cutoff: '2026-12-07', day: '2026-12-25' }
};
