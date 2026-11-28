/* Our Moons — store settings. Edit these, commit, and Vercel redeploys. */
window.OM_CONFIG = {
  brand: 'Our Moons',
  email: 'info@ourmoonsco.com',
  currency: 'USD',
  currencySymbol: '$',
  freeShippingThreshold: 99,
  // Display prices shown on the page. Leave null to hide a price until it is set.
  // The amounts charged come from your Stripe prices (see README), so keep the two in step.
  prices: { poster: 45, framed: 95, canvas: 109, card: 12 },
  shipping: 9.95,
  // Meta (Facebook/Instagram) Pixel ID. Loads only after a visitor accepts marketing cookies.
  metaPixelId: ''
};
