import { createEvent, eventInput, expectArray, expectErrorFormat, listAllEvents, randomId, } from '../fixtures.js';
// M3 v0.3 contract: Postgres persistence with seed data for venues,
// events, ticket tiers and seats, read through new endpoints.
export const SEEDED_EVENT_TITLE = 'Ticketa Launch Night';
const isVenue = (v) => typeof v?.id === 'string' && typeof v.name === 'string' && typeof v.city === 'string' && typeof v.capacity === 'number';
const isTier = (t) => typeof t?.id === 'string' &&
    typeof t.eventId === 'string' &&
    typeof t.name === 'string' &&
    Number.isInteger(t.priceCents) &&
    typeof t.currency === 'string';
const isSeat = (s) => typeof s?.id === 'string' &&
    typeof s.eventId === 'string' &&
    typeof s.tierId === 'string' &&
    typeof s.section === 'string' &&
    typeof s.row === 'string' &&
    Number.isInteger(s.number) &&
    typeof s.status === 'string';
async function venues(ctx) {
    const list = expectArray(ctx, await ctx.request('GET', '/venues'));
    ctx.assert(list.length > 0 && list.every(isVenue), 'Venue[] with at least one { id, name, city, capacity }', list);
    return list;
}
async function seededEvent(ctx) {
    const event = (await listAllEvents(ctx)).find((e) => e.title === SEEDED_EVENT_TITLE);
    ctx.assert(event !== undefined, `a seeded event titled "${SEEDED_EVENT_TITLE}" (run npm run db:seed)`, 'no such event');
    return event;
}
export const m3Checks = [
    {
        id: 'M3-venues',
        milestone: 3,
        title: 'GET /venues lists the seeded venues',
        async run(ctx) {
            await venues(ctx);
        },
    },
    {
        id: 'M3-seeded-event',
        milestone: 3,
        title: `The seed creates "${SEEDED_EVENT_TITLE}" at a venue`,
        async run(ctx) {
            const event = await seededEvent(ctx);
            const ids = (await venues(ctx)).map((v) => v.id);
            ctx.assert(typeof event.venueId === 'string' && ids.includes(event.venueId), 'a venueId from GET /venues', event.venueId);
        },
    },
    {
        id: 'M3-ticket-tiers',
        milestone: 3,
        title: 'GET /events/:id/tiers lists at least 2 tiers of the seeded event',
        async run(ctx) {
            const event = await seededEvent(ctx);
            const tiers = expectArray(ctx, await ctx.request('GET', `/events/${event.id}/tiers`));
            ctx.assert(tiers.length >= 2 && tiers.every((t) => isTier(t) && t.eventId === event.id), `2+ TicketTier { id, eventId: "${event.id}", name, priceCents, currency }`, tiers);
        },
    },
    {
        id: 'M3-seats',
        milestone: 3,
        title: 'GET /events/:id/seats lists at least 10 seats in row order',
        async run(ctx) {
            const event = await seededEvent(ctx);
            const tierIds = new Set(expectArray(ctx, await ctx.request('GET', `/events/${event.id}/tiers`)).map((t) => t.id));
            const seats = expectArray(ctx, await ctx.request('GET', `/events/${event.id}/seats`));
            const statuses = ctx.target >= 6 ? ['available', 'held', 'sold'] : ['available'];
            ctx.assert(seats.length >= 10 &&
                seats.every((s) => isSeat(s) && s.eventId === event.id && tierIds.has(s.tierId) && statuses.includes(s.status)), `10+ Seat { id, eventId, tierId (one of the event's tiers), section, row, number, status: ${statuses.join(' | ')} }`, seats.slice(0, 3));
            for (let i = 1; i < seats.length; i++) {
                const [a, b] = [seats[i - 1], seats[i]];
                if (a.section === b.section && a.row === b.row) {
                    ctx.assert(a.number < b.number, `seats of ${a.section} row ${a.row} ordered by number`, `${a.number} before ${b.number}`);
                }
            }
        },
    },
    {
        id: 'M3-unknown-event-children',
        milestone: 3,
        title: 'Tiers and seats of an unknown event answer 404',
        async run(ctx) {
            const id = randomId();
            expectErrorFormat(ctx, await ctx.request('GET', `/events/${id}/tiers`), 404);
            expectErrorFormat(ctx, await ctx.request('GET', `/events/${id}/seats`), 404);
        },
    },
    {
        id: 'M3-event-venue',
        milestone: 3,
        title: 'POST /events stores an optional venueId and rejects an unknown one',
        async run(ctx) {
            const [venue] = await venues(ctx);
            const withVenue = (await createEvent(ctx, { venueId: venue.id }));
            ctx.assert(withVenue.venueId === venue.id, `venueId "${venue.id}"`, withVenue.venueId);
            const without = (await createEvent(ctx));
            ctx.assert(without.venueId === null, 'venueId null when none is sent', without.venueId);
            const res = await ctx.request('POST', '/events', { ...eventInput(ctx), venueId: randomId() }, await ctx.writeHeaders());
            expectErrorFormat(ctx, res, 400);
        },
    },
];
