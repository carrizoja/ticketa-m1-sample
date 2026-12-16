import { CheckFailure } from '../context.js';
import { expectErrorFormat, randomId } from '../fixtures.js';
import { connectSocketIo } from '../socketio.js';
import { signStripePayload, webhookSecret } from '../stripe.js';
import { availableSeat, bearer, seatStatus, signupToken, sleep, } from './m6.js';
function expectOrder(ctx, res, status, reservationId, orderStatus) {
    ctx.expectStatus(res, status);
    const order = res.body;
    ctx.assert(typeof order?.id === 'string' &&
        order.reservationId === reservationId &&
        order.status === orderStatus &&
        Number.isInteger(order.amountCents) &&
        order.amountCents > 0 &&
        typeof order.currency === 'string' &&
        order.currency.length > 0 &&
        (order.checkoutUrl === null || typeof order.checkoutUrl === 'string'), `an Order { id, reservationId: "${reservationId}", status: "${orderStatus}", amountCents > 0, currency, checkoutUrl: string | null }`, res.body);
    return order;
}
async function hold(ctx, token) {
    const { seat, eventId } = await availableSeat(ctx);
    const res = await ctx.request('POST', '/reservations', { seatId: seat.id }, bearer(token));
    ctx.expectStatus(res, 201);
    return { eventId, reservation: res.body };
}
async function waitForExpiry(ctx, reservationId, token) {
    let status = 'held';
    const deadline = Date.now() + 15_000;
    while (status !== 'expired' && Date.now() < deadline) {
        await sleep(250);
        const res = await ctx.request('GET', `/reservations/${reservationId}`, undefined, bearer(token));
        ctx.expectStatus(res, 200);
        status = res.body.status;
    }
    ctx.assert(status === 'expired', `reservation ${reservationId} reading "expired" after its TTL`, status);
}
/** A Stripe `checkout.session.completed` event naming `orderId`. */
function checkoutCompleted(eventId, orderId) {
    return {
        id: eventId,
        object: 'event',
        type: 'checkout.session.completed',
        created: Math.floor(Date.now() / 1000),
        livemode: false,
        data: {
            object: {
                id: `cs_test_${randomId().replace(/-/g, '')}`,
                object: 'checkout.session',
                mode: 'payment',
                status: 'complete',
                payment_status: 'paid',
                metadata: { orderId },
            },
        },
    };
}
/** POSTs `event` to the webhook signed with `secret` (default: the shared one). */
function deliver(ctx, event, secret = webhookSecret()) {
    // ctx.request serializes the body with JSON.stringify, so signing the
    // same serialization signs the exact bytes the API receives.
    return ctx.request('POST', '/webhooks/stripe', event, {
        'Stripe-Signature': signStripePayload(JSON.stringify(event), secret),
    });
}
const newEventId = () => `evt_checkpoint_${randomId().replace(/-/g, '')}`;
async function readOrder(ctx, id, token, reservationId, status) {
    return expectOrder(ctx, await ctx.request('GET', `/orders/${id}`, undefined, bearer(token)), 200, reservationId, status);
}
async function subscribe(ctx, eventId) {
    let client;
    try {
        client = await connectSocketIo(ctx.baseUrl, '/availability');
    }
    catch (error) {
        throw new CheckFailure('a Socket.IO connection to the /availability namespace', error instanceof Error ? error.message : String(error));
    }
    try {
        await client.emitWithAck('subscribe', { eventId });
    }
    catch (error) {
        client.close();
        throw new CheckFailure(`an acknowledgement of "subscribe" { "eventId": "${eventId}" }`, error instanceof Error ? error.message : String(error));
    }
    return client;
}
async function expectSeatUpdate(ctx, client, eventId, seatId, status, timeoutMs = 10_000) {
    const matches = (e) => {
        const data = e.data;
        return e.name === 'seat.updated' && data?.eventId === eventId && data.seatId === seatId && data.status === status;
    };
    try {
        await client.waitFor(matches, timeoutMs);
    }
    catch {
        ctx.assert(false, `a "seat.updated" { eventId: "${eventId}", seatId: "${seatId}", status: "${status}" } on /availability`, client.events.length > 0 ? client.events : 'no events received');
    }
}
export const m7Checks = [
    {
        id: 'M7-orders',
        milestone: 7,
        title: 'POST /orders opens a pending order for the owner of a held reservation only',
        async run(ctx) {
            const owner = await signupToken(ctx);
            const stranger = await signupToken(ctx);
            const { reservation } = await hold(ctx, owner.token);
            expectErrorFormat(ctx, await ctx.request('POST', '/orders', { reservationId: reservation.id }), 401);
            expectErrorFormat(ctx, await ctx.request('POST', '/orders', { reservationId: reservation.id }, bearer(stranger.token)), 403);
            expectErrorFormat(ctx, await ctx.request('POST', '/orders', { reservationId: randomId() }, bearer(owner.token)), 404);
            const order = expectOrder(ctx, await ctx.request('POST', '/orders', { reservationId: reservation.id }, bearer(owner.token)), 201, reservation.id, 'pending');
            await readOrder(ctx, order.id, owner.token, reservation.id, 'pending');
            const strangerRead = await ctx.request('GET', `/orders/${order.id}`, undefined, bearer(stranger.token));
            ctx.assert(strangerRead.status === 403 || strangerRead.status === 404, `GET /orders/${order.id} as someone else answering 403 or 404`, strangerRead.status);
            expectErrorFormat(ctx, await ctx.request('GET', `/orders/${order.id}/ticket`, undefined, bearer(owner.token)), 404);
            // A hold that lapsed cannot be ordered any more.
            const { reservation: lapsing } = await hold(ctx, owner.token);
            await waitForExpiry(ctx, lapsing.id, owner.token);
            expectErrorFormat(ctx, await ctx.request('POST', '/orders', { reservationId: lapsing.id }, bearer(owner.token)), 409);
        },
    },
    {
        id: 'M7-webhook-signature',
        milestone: 7,
        title: 'POST /webhooks/stripe refuses a missing or wrong Stripe-Signature with 400 and no effect',
        async run(ctx) {
            const owner = await signupToken(ctx);
            const { reservation } = await hold(ctx, owner.token);
            const order = expectOrder(ctx, await ctx.request('POST', '/orders', { reservationId: reservation.id }, bearer(owner.token)), 201, reservation.id, 'pending');
            const event = checkoutCompleted(newEventId(), order.id);
            expectErrorFormat(ctx, await ctx.request('POST', '/webhooks/stripe', event), 400);
            expectErrorFormat(ctx, await deliver(ctx, event, 'whsec_not_the_endpoint_secret'), 400);
            await readOrder(ctx, order.id, owner.token, reservation.id, 'pending');
        },
    },
    {
        id: 'M7-payment-ticket',
        milestone: 7,
        title: 'A signed checkout.session.completed pays the order once and issues a QR ticket',
        async run(ctx) {
            const owner = await signupToken(ctx);
            const stranger = await signupToken(ctx);
            const { eventId, reservation } = await hold(ctx, owner.token);
            const order = expectOrder(ctx, await ctx.request('POST', '/orders', { reservationId: reservation.id }, bearer(owner.token)), 201, reservation.id, 'pending');
            const event = checkoutCompleted(newEventId(), order.id);
            ctx.expectStatus(await deliver(ctx, event), 200);
            await readOrder(ctx, order.id, owner.token, reservation.id, 'paid');
            const reservationRead = await ctx.request('GET', `/reservations/${reservation.id}`, undefined, bearer(owner.token));
            ctx.expectStatus(reservationRead, 200);
            ctx.assert(reservationRead.body.status === 'confirmed', `reservation ${reservation.id} reading "confirmed"`, reservationRead.body);
            const seatNow = await seatStatus(ctx, eventId, reservation.seatId);
            ctx.assert(seatNow === 'sold', `seat ${reservation.seatId} showing "sold"`, seatNow);
            const ticketRes = await ctx.request('GET', `/orders/${order.id}/ticket`, undefined, bearer(owner.token));
            ctx.expectStatus(ticketRes, 200);
            const ticket = ticketRes.body;
            ctx.assert(typeof ticket?.id === 'string' &&
                ticket.orderId === order.id &&
                ticket.seatId === reservation.seatId &&
                typeof ticket.code === 'string' &&
                ticket.code.length > 0, `a Ticket { id, orderId: "${order.id}", seatId: "${reservation.seatId}", code }`, ticketRes.body);
            const qr = await ctx.request('GET', `/tickets/${ticket.id}/qr.png`, undefined, bearer(owner.token));
            ctx.expectStatus(qr, 200);
            const contentType = qr.headers.get('content-type') ?? '';
            ctx.assert(contentType.startsWith('image/png'), 'Content-Type image/png', contentType);
            // A PNG starts with the bytes 89 50 4E 47 ("\x89PNG").
            ctx.assert(qr.text.slice(1, 4) === 'PNG', 'a PNG image body', qr.text.slice(0, 8));
            const strangerQr = await ctx.request('GET', `/tickets/${ticket.id}/qr.png`, undefined, bearer(stranger.token));
            ctx.assert(strangerQr.status === 403 || strangerQr.status === 404, `GET /tickets/${ticket.id}/qr.png as someone else answering 403 or 404`, strangerQr.status);
            // Stripe retries deliveries: the same event id is acknowledged
            // again without a second effect.
            ctx.expectStatus(await deliver(ctx, event), 200);
            const again = await ctx.request('GET', `/orders/${order.id}/ticket`, undefined, bearer(owner.token));
            ctx.expectStatus(again, 200);
            ctx.assert(again.body.id === ticket.id, `the same ticket ${ticket.id} after the replayed event`, again.body);
            // Idempotency is keyed on the event id: a replay carrying another
            // order must not pay that order.
            const { reservation: second } = await hold(ctx, owner.token);
            const secondOrder = expectOrder(ctx, await ctx.request('POST', '/orders', { reservationId: second.id }, bearer(owner.token)), 201, second.id, 'pending');
            ctx.expectStatus(await deliver(ctx, { ...event, data: checkoutCompleted(String(event.id), secondOrder.id).data }), 200);
            await readOrder(ctx, secondOrder.id, owner.token, second.id, 'pending');
            // A confirmed reservation cannot be ordered again.
            expectErrorFormat(ctx, await ctx.request('POST', '/orders', { reservationId: reservation.id }, bearer(owner.token)), 409);
        },
    },
    {
        id: 'M7-availability-websocket',
        milestone: 7,
        title: 'Socket.IO /availability broadcasts seat.updated for held, available-again and sold seats',
        async run(ctx) {
            const owner = await signupToken(ctx);
            const { eventId } = await availableSeat(ctx);
            const client = await subscribe(ctx, eventId);
            try {
                // A hold that lapses comes back as available. (Done first: with
                // the verifier's 3-second TTL any other hold would lapse meanwhile.)
                const { reservation: lapsing } = await hold(ctx, owner.token);
                await expectSeatUpdate(ctx, client, eventId, lapsing.seatId, 'held');
                await expectSeatUpdate(ctx, client, eventId, lapsing.seatId, 'available', 15_000);
                // A paid hold is sold.
                const { reservation } = await hold(ctx, owner.token);
                await expectSeatUpdate(ctx, client, eventId, reservation.seatId, 'held');
                const order = expectOrder(ctx, await ctx.request('POST', '/orders', { reservationId: reservation.id }, bearer(owner.token)), 201, reservation.id, 'pending');
                ctx.expectStatus(await deliver(ctx, checkoutCompleted(newEventId(), order.id)), 200);
                await expectSeatUpdate(ctx, client, eventId, reservation.seatId, 'sold');
            }
            finally {
                client.close();
            }
        },
    },
];
