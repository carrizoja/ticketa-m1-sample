import { createEvent, eventInput, expectArray, expectErrorFormat, listAllEvents, randomId, } from '../fixtures.js';
// M2 v0.2 contract: validation, Nest's error format, and configuration
// (EVENTS_DEFAULT_LIMIT, default 20).
const DEFAULT_LIMIT = 20;
export const m2Checks = [
    {
        id: 'M2-create-missing-fields',
        milestone: 2,
        title: 'POST /events without fields answers 400 listing each problem',
        async run(ctx) {
            const res = await ctx.request('POST', '/events', {}, await ctx.writeHeaders());
            expectErrorFormat(ctx, res, 400);
            const message = res.body.message;
            ctx.assert(Array.isArray(message) && message.length >= 4, 'one message per missing field (4+)', message);
        },
    },
    {
        id: 'M2-create-invalid-fields',
        milestone: 2,
        title: 'POST /events rejects each invalid field with 400',
        async run(ctx) {
            const headers = await ctx.writeHeaders();
            const invalid = [
                { title: '' },
                { title: 'x'.repeat(121) },
                { title: 42 },
                { description: 'x'.repeat(2001) },
                { venue: '' },
                { venue: 'x'.repeat(121) },
                { startsAt: 'tomorrow night' },
            ];
            for (const override of invalid) {
                expectErrorFormat(ctx, await ctx.request('POST', '/events', { ...eventInput(ctx), ...override }, headers), 400);
            }
        },
    },
    {
        id: 'M2-create-unknown-property',
        milestone: 2,
        title: 'POST /events rejects unknown properties with 400',
        async run(ctx) {
            const res = await ctx.request('POST', '/events', { ...eventInput(ctx), price: 100 }, await ctx.writeHeaders());
            expectErrorFormat(ctx, res, 400);
        },
    },
    {
        id: 'M2-update-validation',
        milestone: 2,
        title: 'PATCH /events/:id rejects invalid or unknown fields and keeps the event',
        async run(ctx) {
            const created = await createEvent(ctx);
            const headers = await ctx.writeHeaders();
            expectErrorFormat(ctx, await ctx.request('PATCH', `/events/${created.id}`, { startsAt: 'soon' }, headers), 400);
            expectErrorFormat(ctx, await ctx.request('PATCH', `/events/${created.id}`, { soldOut: true }, headers), 400);
            const after = await ctx.request('GET', `/events/${created.id}`);
            ctx.expectStatus(after, 200);
            ctx.assert(after.body.startsAt === created.startsAt, `startsAt still ${created.startsAt}`, after.body);
        },
    },
    {
        id: 'M2-not-found-format',
        milestone: 2,
        title: 'GET /events/:id for an unknown id answers 404 "Event <id> not found"',
        async run(ctx) {
            const id = randomId();
            const res = await ctx.request('GET', `/events/${id}`);
            expectErrorFormat(ctx, res, 404);
            const body = res.body;
            ctx.assert(body.error === 'Not Found' && body.message === `Event ${id} not found`, `{ "error": "Not Found", "message": "Event ${id} not found" }`, res.text);
        },
    },
    {
        id: 'M2-unknown-route-format',
        milestone: 2,
        title: 'An unknown route answers 404 in the error format',
        async run(ctx) {
            expectErrorFormat(ctx, await ctx.request('GET', `/no-such-route-${randomId()}`), 404);
        },
    },
    {
        id: 'M2-list-invalid-query',
        milestone: 2,
        title: 'GET /events rejects an out-of-range limit or offset with 400',
        async run(ctx) {
            for (const query of ['limit=0', 'limit=101', 'limit=ten', 'offset=-1', 'offset=abc']) {
                expectErrorFormat(ctx, await ctx.request('GET', `/events?${query}`), 400);
            }
        },
    },
    {
        id: 'M2-list-pagination',
        milestone: 2,
        title: `GET /events returns ${DEFAULT_LIMIT} by default and honors limit and offset`,
        async run(ctx) {
            let all = await listAllEvents(ctx);
            for (let i = all.length; i <= DEFAULT_LIMIT; i++)
                await createEvent(ctx);
            all = await listAllEvents(ctx);
            const firstPage = expectArray(ctx, await ctx.request('GET', '/events'));
            ctx.assert(firstPage.length === DEFAULT_LIMIT, `${DEFAULT_LIMIT} events by default (EVENTS_DEFAULT_LIMIT) with ${all.length} stored`, `${firstPage.length} events`);
            const one = expectArray(ctx, await ctx.request('GET', '/events?limit=1&offset=1'));
            ctx.assert(one.length === 1 && one[0].id === all[1].id, `exactly the second event (${all[1].id})`, one.map((e) => e.id));
        },
    },
];
