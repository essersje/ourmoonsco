# Our Moons

The sales site for the Three Moons print: the moon the night each of you was born, and the moon the night you met, with a relationship moon reading.

A static site (plain HTML, CSS and JavaScript) with one Vercel serverless function for Stripe Checkout. No build step.

## What's where

| Path | What it is |
| --- | --- |
| `index.html` | The sales page, moon builder and moon reading |
| `shipping.html`, `returns.html`, `terms.html`, `privacy.html`, `cookies.html`, `contact.html`, `accessibility.html` | Policy and help pages |
| `thank-you.html`, `404.html` | After checkout, and page not found |
| `assets/js/catalog.js` | **Products and prices**: formats, sizes, frames, papers, canvas depths, reading card, shipping |
| `assets/js/config.js` | Store email and Meta Pixel ID |
| `customize.html`, `assets/js/customize.js` | The step-by-step print funnel |
| `assets/js/builder.js` | Moon maths, print preview, moon reading, gallery, checkout button |
| `assets/js/site.js` | Cookie banner and preferences (honours Global Privacy Control) |
| `api/checkout.js` | Creates the Stripe Checkout session with every personalisation detail in its metadata |
| `assets/js/vendor/` | Astronomy Engine and the city / time-zone list |

## How the moons are calculated

Each moon uses [Astronomy Engine](https://github.com/cosinekitty/astronomy), which is checked against NASA JPL data. Every date is read in its own city's time zone (from the city list), and cities south of the equator get the southern-hemisphere view. With no birth time we use midday; the night you met defaults to 9 pm.

## The buying flow

1. **Sales page** (`index.html`): she enters names, birthdays, birth cities and the night they met, sees the moons and the relationship moon reading, picks a colour and wording, then taps "Choose size & frame".
2. **Funnel** (`customize.html`, `assets/js/customize.js`): format → size (shown to scale) → frame (framed only) → paper, or depth for canvas → reading card → review → Stripe Checkout.

All formats, sizes, frames, papers, depths and prices are in `assets/js/catalog.js`. Checkout re-prices every order from that file on the server, so prices can't be tampered with.

## Turning on checkout

Add **one** environment variable in Vercel → Project → Settings → Environment Variables, then redeploy:

- `STRIPE_SECRET_KEY`: `sk_test_...` to test, `sk_live_...` to take real orders

Nothing needs creating in Stripe: products and shipping are sent with each checkout. Each order's names, dates, cities, wording, colour, format, size, frame and paper are saved in the Stripe payment's metadata. Until the key is set, the checkout button asks people to email instead.

## Gelato

`scripts/gelato-sync.mjs` reads your Gelato catalog so every option maps to a real Gelato product:

```
GELATO_API_KEY=... node scripts/gelato-sync.mjs
```

Keep the API key out of the code: add it in Vercel as `GELATO_API_KEY` when automatic order sending is turned on.

## Before launch

Search the HTML for `class="todo"` and fill in:
- Legal business name, mailing address and phone number (required for distance sales under Québec's Consumer Protection Act)
- Print and fulfilment partner, and email provider (privacy policy)

Also: replace the AI product photos with photos of the real print, and consider a French version of the site for Québec customers.

## Local preview

Any static server works, for example `npx serve .` (the `/api` function only runs on Vercel or with `vercel dev`).
