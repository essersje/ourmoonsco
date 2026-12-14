// Stripe → Gelato. When a checkout is paid, place the print order with Gelato.
//
// Security: we don't trust the posted body. We take only the event id from it and fetch the
// event straight from Stripe with our secret key, so forged requests can't create orders.
//
// Vercel environment variables:
//   STRIPE_SECRET_KEY   (already set for checkout)
//   GELATO_API_KEY      your Gelato API key
//   GELATO_ORDER_TYPE   unset or "order" (default: paid orders go straight to production) or "draft" (orders wait in Gelato for you to approve)
//   SITE_URL            optional, e.g. https://ourmoonsco.vercel.app
//   TIKTOK_ACCESS_TOKEN optional, reports purchases to TikTok's Events API (see lib/tiktok.js)
const email = require('../lib/email.js');
const emails = require('../lib/emails.js');
const lead = require('../lib/lead.js');
const stripe = require('../lib/stripe.js');
const gelato = require('../lib/gelato.js');
const tiktok = require('../lib/tiktok.js');
const events = require('../lib/events.js');
const { orderFromSession } = require('../lib/order.js');
const C = require('../assets/js/catalog.js');

function readRaw(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e6) reject(new Error('too large')); });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}
const split = (name) => {
  const parts = String(name || '').trim().split(/\s+/);
  return { firstName: parts[0] || 'Customer', lastName: parts.slice(1).join(' ') || '-' };
};

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).send('Method not allowed');
  let id;
  try {
    const raw = typeof req.body === 'string' ? req.body : (req.body && typeof req.body === 'object' ? JSON.stringify(req.body) : await readRaw(req));
    id = JSON.parse(raw).id;
  } catch (e) { return res.status(400).send('Bad payload'); }
  if (!/^evt_[A-Za-z0-9]+$/.test(String(id))) return res.status(400).send('Bad event');

  try {
    const event = await stripe.get('events/' + id); // trusted copy, straight from Stripe
    if (event.type !== 'checkout.session.completed' && event.type !== 'checkout.session.async_payment_succeeded') return res.status(200).json({ ignored: event.type });
    const session = await stripe.get('checkout/sessions/' + event.data.object.id);
    if (session.payment_status !== 'paid') return res.status(200).json({ waiting: session.payment_status });
    if (!session.metadata || !session.metadata.format) return res.status(200).json({ ignored: 'not an Our Moons order' });
    // The /admin dashboard: record the purchase (once per session, even if Stripe resends the event).
    await events.recordOrder(session).catch((e) => console.error('record order', e.message));

    // Idempotency: Stripe can resend events, so we record the Gelato order on the payment.
    const pi = session.payment_intent ? await stripe.get('payment_intents/' + session.payment_intent) : null;
    if (pi && pi.metadata && pi.metadata.gelato_order_id) return res.status(200).json({ already: pi.metadata.gelato_order_id });

    const order = orderFromSession(session);
    const proto = req.headers['x-forwarded-proto'] || 'https';
    const origin = process.env.SITE_URL || (proto + '://' + req.headers.host);
    const fileUrl = (k) => `${origin}/api/print-file?s=${session.id}&k=${k}&sig=${stripe.sign(session.id + ':' + k)}`;

    // The moon reading PDF: a signed link we can email (and that we keep on the payment for reference).
    const readingUrl = `${origin}/api/reading?s=${session.id}&sig=${stripe.sign(session.id + ':reading')}`;

    const print = await gelato.resolve(order);
    if (!print.productUid) throw new Error('No Gelato product found for ' + JSON.stringify(order));
    const items = [{ itemReferenceId: session.id + '-print', productUid: print.productUid, quantity: 1, files: [{ type: 'default', url: fileUrl('print') }] }];

    const ship = session.shipping_details || (session.collected_information && session.collected_information.shipping_details) || {};
    const a = ship.address || {};
    const cust = session.customer_details || {};
    const nm = split(ship.name || cust.name);
    // Which shipping did they pay for? We tag each Stripe shipping rate with the Gelato method.
    const rateRef = session.shipping_cost && session.shipping_cost.shipping_rate;
    const rateId = rateRef && (typeof rateRef === 'string' ? rateRef : rateRef.id);
    const rate = rateId ? await stripe.get('shipping_rates/' + rateId).catch(() => null) : null;
    const express = !!(rate && rate.metadata && rate.metadata.gelato_method === 'express');
    let shippingNote = express ? 'express' : 'standard';

    const gelatoBody = {
      orderType: process.env.GELATO_ORDER_TYPE === 'draft' ? 'draft' : 'order',
      orderReferenceId: session.id,
      customerReferenceId: cust.email || session.id,
      currency: 'USD',
      items,
      shippingAddress: {
        firstName: nm.firstName, lastName: nm.lastName,
        addressLine1: a.line1 || '', addressLine2: a.line2 || '', city: a.city || '', postCode: a.postal_code || '',
        state: a.state || '', country: a.country || '', email: cust.email || '', phone: cust.phone || ''
      },
      metadata: [{ key: 'stripe_session', value: session.id }]
    };
    let gelatoOrder;
    if (express) {
      try {
        gelatoOrder = await gelato.createOrder(Object.assign({ shipmentMethodUid: 'express' }, gelatoBody));
      } catch (e) {
        // Gelato had no express service for this address: ship it standard and refund the difference.
        if (!/shipment|express|method/i.test(e.message)) throw e;
        console.error('express unavailable, shipping standard:', e.message);
        gelatoOrder = await gelato.createOrder(gelatoBody);
        const paid = (session.shipping_cost && session.shipping_cost.amount_subtotal) || 0;
        const standard = C.shippingFor(session.amount_subtotal || 0);
        if (pi && paid > standard) {
          await stripe.post('refunds', { payment_intent: pi.id, amount: paid - standard, metadata: { reason: 'express_unavailable' } }).catch((r) => console.error('express refund', r.message));
        }
        shippingNote = 'standard (express unavailable, difference refunded)';
      }
    } else {
      gelatoOrder = await gelato.createOrder(gelatoBody);
    }

    // She bought: cancel any saved-design follow-up emails, and send the order email with her moon reading.
    const mail = [];
    const parsedLead = lead.parseToken(session.metadata.lead);
    if (parsedLead && email.enabled()) mail.push(...parsedLead.ids.map((id) => email.cancel(id).catch(() => null)));
    if (email.enabled() && cust.email) {
      const m = emails.order({ order, readingUrl, origin, express });
      mail.push(email.send({ to: cust.email, ...m }).catch((e) => console.error('order email', e.message)));
    }
    // TikTok Events API: the purchase, only for buyers who accepted marketing cookies.
    const md = session.metadata;
    if (md.tt_ok === '1' && tiktok.enabled()) {
      const cid = [order.format || md.format, md.size].filter(Boolean).join('-') || 'three-moons-print';
      mail.push(tiktok.send({
        event: 'Purchase',
        eventId: session.id,
        time: session.created,
        url: md.tt_url || origin + '/customize',
        user: { email: cust.email, phone: cust.phone, externalId: cust.email, ttp: md.tt_ttp, ttclid: md.tt_clid, ip: md.tt_ip, ua: md.tt_ua },
        properties: {
          currency: String(session.currency || 'usd').toUpperCase(),
          value: (session.amount_total || 0) / 100,
          order_id: session.id,
          content_type: 'product', content_id: cid, content_name: 'Three Moons print', quantity: 1, price: (session.amount_subtotal || 0) / 100,
          contents: [{ content_id: cid, content_type: 'product', content_name: 'Three Moons print', quantity: 1, price: (session.amount_subtotal || 0) / 100 }]
        }
      }).catch((e) => console.error('tiktok event', e.message)));
    }
    await Promise.all(mail);

    if (pi) await stripe.post('payment_intents/' + pi.id, { metadata: { gelato_order_id: gelatoOrder.id || 'created', gelato_product: print.productUid, reading_pdf: readingUrl, shipping: shippingNote } });
    return res.status(200).json({ gelato: gelatoOrder.id, product: print.productUid, reading: readingUrl, shipping: shippingNote });
  } catch (e) {
    console.error('webhook error', e && e.message);
    return res.status(500).json({ error: e && e.message }); // Stripe retries for up to 3 days
  }
};
