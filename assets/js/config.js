/* Our Moons — store settings. Edit these, commit, and Vercel redeploys. */
window.OM_CONFIG = {
  brand: 'Our Moons',
  email: 'info@ourmoonsco.com',
  currencySymbol: '$',
  freeShippingThreshold: 99,
  // Display prices shown on the page. Leave null to hide a price until it is set.
  // The amounts charged come from your Stripe prices (see README), so keep the two in step.
  prices: { poster: null, framed: null, canvas: null, card: null },
  // Meta (Facebook/Instagram) Pixel ID. Loads only after a visitor accepts marketing cookies.
  metaPixelId: ''
};
