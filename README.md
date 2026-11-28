# Our Moons

The sales site for the Three Moons print: the moon the night each of you was born, and the moon the night you met, with a relationship moon reading.

A static site (plain HTML, CSS and JavaScript) with one Vercel serverless function for Stripe Checkout. No build step.

## What's where

| Path | What it is |
| --- | --- |
| `index.html` | The sales page, print builder and moon reading |
| `shipping.html`, `returns.html`, `terms.html`, `privacy.html`, `cookies.html`, `contact.html`, `accessibility.html` | Policy and help pages |
| `thank-you.html`, `404.html` | After checkout, and page not found |
| `assets/js/config.js` | **Store settings**: email, display prices, free-shipping threshold, Meta Pixel ID |
| `assets/js/builder.js` | Moon maths, print preview, moon reading, gallery, checkout button |
| `assets/js/site.js` | Cookie banner and preferences (honours Global Privacy Control) |
| `api/checkout.js` | Creates the Stripe Checkout session with every personalisation detail in its metadata |
| `assets/js/vendor/` | Astronomy Engine and the city / time-zone list |

## How the moons are calculated

Each moon uses [Astronomy Engine](https://github.com/cosinekitty/astronomy), which is checked against NASA JPL data. Every date is read in its own city's time zone (from the city list), and cities south of the equator get the southern-hemisphere view. With no birth time we use midday; the night you met defaults to 9 pm.

## Turning on checkout

Until these are set, the Checkout button asks people to email instead.

1. In Stripe, create products and prices for: Poster, Framed poster, Canvas, and the Moon reading card.
2. Create two shipping rates: a standard rate (for orders under $99) and a $0 free rate.
3. In Vercel → Project → Settings → Environment Variables, add:
   - `STRIPE_SECRET_KEY`
   - `STRIPE_PRICE_POSTER`, `STRIPE_PRICE_FRAMED`, `STRIPE_PRICE_CANVAS`, `STRIPE_PRICE_CARD`
   - `STRIPE_SHIPPING_RATE_STANDARD`, `STRIPE_SHIPPING_RATE_FREE`
   - `FREE_SHIPPING_THRESHOLD` (in cents; defaults to `9900`)
   - `SITE_URL` (optional, e.g. `https://ourmoonsco.com`)
4. Put the same display prices in `assets/js/config.js` so they appear on the page.
5. Redeploy.

Each order's names, dates, times, cities, words, colour and format are saved in the Stripe payment's metadata, which your print partner or you can read from the Stripe dashboard.

## Before launch

Search the HTML for `class="todo"` and fill in:
- Legal business name, mailing address and phone number (required for distance sales under Québec's Consumer Protection Act)
- Print and fulfilment partner, and email provider (privacy policy)

Also: replace the AI product photos with photos of the real print, and consider a French version of the site for Québec customers.

## Local preview

Any static server works, for example `npx serve .` (the `/api` function only runs on Vercel or with `vercel dev`).
