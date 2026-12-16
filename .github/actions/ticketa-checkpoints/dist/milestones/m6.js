import { expectArray, expectErrorFormat, listAllEvents, randomId } from '../fixtures.js';
const SEEDED_EVENT_TITLE = 'Ticketa Launch Night';
export const bearer = (token) => ({ Authorization: `Bearer ${token}` });
export async function loginToken(ctx, email, password) {
    const res = await ctx.request('POST', '/auth/login', { email, password });
    ctx.expectStatus(res, 200);
    return res.body.accessToken;
}
export async function signupToken(ctx) {
    const email = `checkpoint-${randomId()}@ticketa.test`;
    const signed = await ctx.request('POST', '/auth/signup', {
        email,
        password: 'Checkpoint123!',
        name: 'Checkpoint User',
    });
    ctx.expectStatus(signed, 201);
    const token = await loginToken(ctx, email, 'Checkpoint123!');
    return { token, userId: signed.body.id };
}
export async function seededSeats(ctx) {
    const event = (await listAllEvents(ctx)).find((e) => e.title === SEEDED_EVENT_TITLE);
    ctx.assert(event !== undefined, `the seeded event "${SEEDED_EVENT_TITLE}" in GET /events`, 'not found');
    const res = await ctx.request('GET', `/events/${event.id}/seats`);
    return { eventId: event.id, seats: expectArray(ctx, res) };
}
export async function availableSeat(ctx) {
    const { eventId, seats } = await seededSeats(ctx);
    const seat = seats.find((s) => s.status === 'available');
    ctx.assert(seat !== undefined, 'an available seat on the seeded event', seats.map((s) => s.status));
    return { eventId, seat: seat };
}
export async function seatStatus(ctx, eventId, seatId) {
    const { seats } = await seededSeats(ctx);
    ctx.assert(eventId.length > 0, 'a seeded event id', eventId);
    const seat = seats.find((s) => s.id === seatId);
    ctx.assert(seat !== undefined, `seat ${seatId} in the seeded event seats`, 'not found');
    return seat.status;
}
export function expectMessage(ctx, res, status, message) {
    expectErrorFormat(ctx, res, status);
    const body = res.body;
    ctx.assert(body.message === message, `message "${message}"`, body.message);
}
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const m6Checks = [
    {
        id: 'M6-reservation-flow',
        milestone: 6,
        title: 'POST /reservations holds a seat, confirm sells it, double booking answers 409',
        async run(ctx) {
            const { seat, eventId } = await availableSeat(ctx);
            const owner = await signupToken(ctx);
            const stranger = await signupToken(ctx);
            expectErrorFormat(ctx, await ctx.request('POST', '/reservations', { seatId: seat.id }), 401);
            expectErrorFormat(ctx, await ctx.request('POST', '/reservations', { seatId: randomId() }, bearer(owner.token)), 404);
            const heldRes = await ctx.request('POST', '/reservations', { seatId: seat.id }, bearer(owner.token));
            ctx.expectStatus(heldRes, 201);
            const held = heldRes.body;
            ctx.assert(held.seatId === seat.id && held.eventId === eventId && held.userId === owner.userId &&
                held.status === 'held' && typeof held.expiresAt === 'string' && Date.parse(held.expiresAt) > Date.now(), `a held Reservation for seat ${seat.id} of event ${eventId} owned by ${owner.userId} with a future expiresAt`, held);
            expectMessage(ctx, await ctx.request('POST', '/reservations', { seatId: seat.id }, bearer(stranger.token)), 409, 'Seat not available');
            ctx.assert((await seatStatus(ctx, eventId, seat.id)) === 'held', `seat ${seat.id} showing "held"`, await seatStatus(ctx, eventId, seat.id));
            expectErrorFormat(ctx, await ctx.request('GET', `/reservations/${held.id}`, undefined, bearer(stranger.token)), 403);
            expectErrorFormat(ctx, await ctx.request('POST', `/reservations/${held.id}/confirm`, undefined, bearer(stranger.token)), 403);
            const confirmedRes = await ctx.request('POST', `/reservations/${held.id}/confirm`, undefined, bearer(owner.token));
            ctx.expectStatus(confirmedRes, 200);
            ctx.assert(confirmedRes.body.status === 'confirmed', 'status "confirmed"', confirmedRes.body);
            ctx.assert((await seatStatus(ctx, eventId, seat.id)) === 'sold', `seat ${seat.id} showing "sold"`, await seatStatus(ctx, eventId, seat.id));
            const mine = await ctx.request('GET', '/me/reservations', undefined, bearer(owner.token));
            ctx.expectStatus(mine, 200);
            const mineList = mine.body;
            ctx.assert(Array.isArray(mineList) && mineList.some((r) => r.id === held.id && r.status === 'confirmed'), `GET /me/reservations containing the confirmed ${held.id}`, mine.body);
        },
    },
    {
        id: 'M6-reservation-expiry',
        milestone: 6,
        title: 'A hold past HOLD_TTL_SECONDS reads expired, frees the seat and refuses confirm',
        async run(ctx) {
            const { seat, eventId } = await availableSeat(ctx);
            const owner = await signupToken(ctx);
            const created = await ctx.request('POST', '/reservations', { seatId: seat.id }, bearer(owner.token));
            ctx.expectStatus(created, 201);
            const reservation = created.body;
            // The verifier runs with HOLD_TTL_SECONDS=3: poll the read until it
            // reports expired (read-time expiry), with a generous deadline.
            let status = reservation.status;
            const deadline = Date.now() + 15_000;
            while (status !== 'expired' && Date.now() < deadline) {
                await sleep(250);
                const res = await ctx.request('GET', `/reservations/${reservation.id}`, undefined, bearer(owner.token));
                ctx.expectStatus(res, 200);
                status = res.body.status;
            }
            ctx.assert(status === 'expired', 'the hold reading "expired" after its TTL', status);
            ctx.assert((await seatStatus(ctx, eventId, seat.id)) === 'available', `seat ${seat.id} showing "available" after expiry`, await seatStatus(ctx, eventId, seat.id));
            expectMessage(ctx, await ctx.request('POST', `/reservations/${reservation.id}/confirm`, undefined, bearer(owner.token)), 409, 'Reservation expired');
            // The freed seat can be held again right away.
            const again = await ctx.request('POST', '/reservations', { seatId: seat.id }, bearer(owner.token));
            ctx.expectStatus(again, 201);
        },
    },
    {
        id: 'M6-reservations-parallel',
        milestone: 6,
        title: '20 simultaneous holds on one seat produce exactly one 201 and nineteen 409',
        async run(ctx) {
            const { seat, eventId } = await availableSeat(ctx);
            const owner = await signupToken(ctx);
            const results = await Promise.all(Array.from({ length: 20 }, () => ctx.request('POST', '/reservations', { seatId: seat.id }, bearer(owner.token))));
            const created = results.filter((r) => r.status === 201);
            const conflicts = results.filter((r) => r.status === 409);
            ctx.assert(created.length === 1 && conflicts.length === 19, 'exactly one 201 and nineteen 409', results.map((r) => r.status));
            const winner = created[0].body;
            const winnerRead = await ctx.request('GET', `/reservations/${winner.id}`, undefined, bearer(owner.token));
            ctx.expectStatus(winnerRead, 200);
            ctx.assert(winnerRead.body.status === 'held', 'the winning reservation reading "held"', winnerRead.body);
            ctx.assert((await seatStatus(ctx, eventId, seat.id)) === 'held', `seat ${seat.id} showing "held" after the race`, await seatStatus(ctx, eventId, seat.id));
            const mine = await ctx.request('GET', '/me/reservations', undefined, bearer(owner.token));
            ctx.expectStatus(mine, 200);
            const activeForSeat = mine.body.filter((r) => r.seatId === seat.id && (r.status === 'held' || r.status === 'confirmed'));
            ctx.assert(activeForSeat.length === 1 && activeForSeat[0].id === winner.id, `exactly one active reservation for seat ${seat.id} (the winner)`, activeForSeat);
        },
    },
    {
        id: 'M6-swagger-docs',
        milestone: 6,
        title: 'GET /docs serves Swagger UI and GET /docs-json the OpenAPI document',
        async run(ctx) {
            const ui = await ctx.request('GET', '/docs');
            ctx.expectStatus(ui, 200);
            ctx.assert(ui.text.toLowerCase().includes('swagger'), 'the Swagger UI page at /docs', ui.text.slice(0, 200));
            const doc = await ctx.request('GET', '/docs-json');
            ctx.expectStatus(doc, 200);
            const body = doc.body;
            ctx.assert(typeof body?.openapi === 'string' && body.openapi.startsWith('3.') && body.paths?.['/reservations']?.post !== undefined, 'an OpenAPI 3 document with POST /reservations', body);
        },
    },
];
