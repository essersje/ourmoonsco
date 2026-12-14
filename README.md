# Our Moons

The sales site for the Three Moons print: the moon the night each of you was born, and the moon the night you met, with a relationship moon reading.

A static site (plain HTML, CSS and JavaScript) with one Vercel serverless function for Stripe Checkout. No build step.

## What's where

| Path | What it is |
| --- | --- |
| `index.html` | The sales page, moon builder and moon reading |
| `shipping.html`, `returns.html`, `terms.html`, `privacy.html`, `cookies.html`, `contact.html`, `accessibility.html` | Policy and help pages |
| `thank-you.html`, `404.html` | After checkout, and page not found |
| `assets/js/catalog.js` | **Products and prices**: formats, sizes, frames, papers, canvas depths, shipping |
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
2. **Funnel** (`customize.html`, `assets/js/customize.js`): format → size (shown to scale) → frame (framed only) → paper, or depth for canvas → review → Stripe Checkout.

All formats, sizes, frames, papers, depths and prices are in `assets/js/catalog.js`. Checkout re-prices every order from that file on the server, so prices can't be tampered with.

## Turning on checkout

Add **one** environment variable in Vercel → Project → Settings → Environment Variables, then redeploy:

- `STRIPE_SECRET_KEY`: `sk_test_...` to test, `sk_live_...` to take real orders

Nothing needs creating in Stripe: products and shipping are sent with each checkout. Each order's names, dates, cities, wording, colour, format, size, frame and paper are saved in the Stripe payment's metadata. Until the key is set, the checkout button asks people to email instead.

## Orders flow to Gelato automatically

1. Stripe sends `checkout.session.completed` to `/api/stripe-webhook`.
2. The webhook fetches the event back from Stripe (so it can't be forged), finds the matching Gelato product, and creates the Gelato order with the customer's shipping address.
3. Gelato downloads the artwork from `/api/print-file`, which renders the print (200 DPI PNG, same moon maths and fonts as the site) on demand. Links are signed, so nobody else can fetch a customer's file.
4. Every order includes the **moon reading PDF** (`lib/reading-pdf.js`, served by `/api/reading`): a 3-page US Letter PDF with a cover in the customer's design and the full reading. The thank-you page links to it, and the webhook saves a signed link on the Stripe payment (`reading_pdf` metadata) for the order email.
5. The Gelato order id is saved on the Stripe payment (metadata `gelato_order_id`), so a retried event never creates a second order.

Vercel environment variables:

| Name | Value |
| --- | --- |
| `STRIPE_SECRET_KEY` | your Stripe secret key |
| `GELATO_API_KEY` | your Gelato API key |
| `GELATO_ORDER_TYPE` | leave unset (or `order`) so paid orders go straight to production; set to `draft` to make them wait in Gelato for your approval |
| `SITE_URL` | optional, e.g. `https://ourmoonsco.vercel.app` |

Check the product mapping any time at `/api/gelato-check?token=YOUR_ADMIN_TOKEN` (add `&attrs=1` for Gelato's raw attributes). `scripts/gelato-sync.mjs` saves the full catalog locally if you want to inspect it.

## Before launch

Search the HTML for `class="todo"` and fill in:
- Legal business name, mailing address and phone number (required for distance sales under Québec's Consumer Protection Act)
- Print and fulfilment partner, and email provider (privacy policy)

Also: replace the AI product photos with photos of the real print, and consider a French version of the site for Québec customers.

## The moon quiz (`/quiz`)

`quiz.html` and `assets/js/quiz.js`: an ad landing page that asks one question per screen, with a bridging page after questions 3, 6 and 8, then shows a personal result: couple type, how rare it is, full moons together, and the print itself, drawn by the same code as the sales page. "Choose size & frame" saves the design and a framed print selection (medium, or large for "for our home") and opens `/customize`. Edit links and saved-design emails go back to `/for-us`.

- Copy comes from the "Our Moons Quiz Funnel Copy" doc. Questions, result texts and rarity maths all live at the top of `quiz.js`.
- Rarity figures come from how often each phase name on the print occurs (`P` in `quiz.js`, measured with Astronomy Engine using the same thresholds as `builder.js`). If those thresholds change, measure again.
- Quiz length for ad tests: `/quiz` (all questions), `/quiz?length=medium`, `/quiz?length=short`.
- The email step appears only once email is set up (same check as "Email me my moons").
- Answers are kept for the browser tab (sessionStorage), so a refresh doesn't lose them.

## Local preview

Any static server works, for example `npx serve .` (the `/api` function only runs on Vercel or with `vercel dev`).

## Email (Resend)

Email turns on by itself once `RESEND_API_KEY` is set in Vercel. Until then the "Email me my moons" box stays hidden and orders still work.

| Variable | What it does |
| --- | --- |
| `RESEND_API_KEY` | Resend API key. Needed for all email. |
| `EMAIL_FROM` | Sender, e.g. `Our Moons <hello@ourmoonsco.com>` (the domain must be verified in Resend). |
| `RESEND_AUDIENCE_ID` | Optional: adds people who opt in to a Resend audience, for future broadcasts. |
| `BUSINESS_ADDRESS` | Postal address in every email footer (required for marketing email under CASL and CAN-SPAM). |

What gets sent:
- **Saved design** (`/api/save-design`): her design with a preview image (`/api/preview`) and a link that reopens it (`/?d=…`). If she ticks the box, two follow-ups are scheduled in Resend: the story of the night they met (next day) and a nudge (3 days later, or the day before the holiday cut-off).
- **Order email** (from the webhook): order summary and her moon reading PDF.
- Buying cancels any follow-ups still scheduled. Every follow-up has an unsubscribe link (`/api/unsubscribe`), including one-click unsubscribe in mail apps.

The holiday cut-off date lives in `assets/js/config.js` (`holiday`), and the holiday upgrade price in `assets/js/catalog.js` (`papers.museum.holiday`).

## Ad landing pages

| Page | Audience |
| --- | --- |
| `/` (also `/for-him`) | Women buying for him (`index.html`, the source page) |
| `/for-her` | Men buying for her |
| `/for-us` | Gender-neutral: any couple, or a couple buying for their home |
| `/quiz` | The moon quiz: any couple, gift or home (see above) |

`for-her.html` and `for-us.html` are generated from `index.html`. After editing `index.html`, run `python3 scripts/landing-variants.py` to rebuild them; the script stops if a piece of copy it swaps has changed. Each page tells the moon creator who the gift is for (`data-partner`) and where to send people back to (`data-page`), so checkout, saved-design emails and "Edit" links return to the same page.

## Shipping (US only)

- We ship to US addresses only (`shipsTo` in `assets/js/catalog.js`). Gelato prints in the US.
- Checkout offers **Standard** (free over $99, otherwise $9.95) and, for framed prints and canvas, paid **Express**.
- Express prices live in `catalog.js` (`express.price`); each one covers Gelato's extra express cost at a 50%+ margin.
  `/api/admin?token=…&shipping=json` lists every Gelato US shipping method and price, and the admin cards show each option's margin with Express.
- When a customer pays for Express, the webhook places the Gelato order with `shipmentMethodUid: "express"`. If Gelato has no express service for that address, it ships standard and refunds the difference automatically.
- Delivery times on the site, at checkout and in emails are Gelato's US order-to-door estimates (`express.days`, `express.standardDays`). The shipping page (`shipping.html`) repeats the times and Express prices: update it if you change them.
- Christmas deadlines: `holiday.cutoff` (standard) and `holiday.expressCutoff` in `assets/js/config.js`.

## Sales dashboard (`/admin`)

The same visitor analytics as the Simple Sketch School site, adapted to this funnel: which landing page, campaign and ad each visitor came from, how far they got, and what sold.

**Log in:** open `/admin`. Your browser asks for a username (type anything) and a password: the `ADMIN_PASSWORD` Vercel variable if you set one, otherwise the same token as `/api/admin`. Logging in marks that browser as yours, so your own visits and test orders are left out of the stats, and the Meta and TikTok pixels don't load for you.

**Turn on visitor tracking:** Vercel → Project → Storage → Create Database → Neon (free plan) → connect to all environments → redeploy. The code reads `DATABASE_URL` / `POSTGRES_URL` (or a prefixed `*_DATABASE_URL`) and creates its `events` table itself. Until then `/admin` shows the Stripe numbers only.

What it shows: headline numbers, the funnel, a **landing pages** table (/, /for-him, /for-her, /for-us, /quiz side by side), the sales page drop-off map (section by section), quiz drop-off (screen by screen), the print options steps, breakdowns by campaign, ad, source, device and country, daily numbers, Stripe orders, recent orders and abandoned checkouts, and a "Start fresh" button that wipes visitor data (Stripe is never touched). Filter everything by period, landing page, campaign, source or device.

How it works:
- `assets/js/analytics.js` gives each browser a random ID and keeps the UTMs, ad click (fbclid, ttclid) and landing page for 30 days (last click wins). It logs stages to `/api/e`, which stores them in Postgres (`lib/events.js`, `lib/db.js`). No names, emails or IP addresses.
- Stages: `landed`, `sec_<section>` (each `<section>` on the sales pages, keyed by its id or heading id), `scroll_25/50/75/100`, `moons` (revealed in the creator, or quiz result), `save_design`, `continue` ("Choose size & frame"), `qz_<screen>` (each quiz screen), `customize_view`, `cz_<step>`, `checkout_click`, `thankyou_view`, and `purchase` (written by the Stripe webhook from verified payments).
- Checkout copies the visitor ID, campaign, landing page and device onto the Stripe payment's metadata, so each sale is credited to the right page and ad.
- Visitors who switch analytics off in cookie settings are still counted, but only for that browser tab (session storage). The cookie and privacy pages describe this.
- If you add or rename a section on the sales page, add it to `SECTIONS` in `api/dashboard.js` so it gets a label and its place in the drop-off map. New quiz screens go in `QUIZ` there.
