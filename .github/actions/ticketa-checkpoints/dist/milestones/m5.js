import { createEvent, expectArray, expectErrorFormat } from '../fixtures.js';
// M5 v0.5 contract: event search (`GET /events?q=&from=&to=`, sorted by
// startsAt) and a readiness probe (`GET /health/ready`). The M1-M4
// checks already cover the rest and still run before these (cumulative).
const titlesOf = (ctx, res) => expectArray(ctx, res).map((event) => event.title);
const expectTitles = (ctx, res, expected) => {
    const titles = titlesOf(ctx, res);
    ctx.assert(titles.length === expected.length && titles.every((title, i) => title === expected[i]), `titles ${JSON.stringify(expected)}`, titles);
};
export const m5Checks = [
    {
        id: 'M5-health-ready',
        milestone: 5,
        title: 'GET /health/ready reports the database as up',
        async run(ctx) {
            const res = await ctx.request('GET', '/health/ready');
            ctx.expectStatus(res, 200);
            const body = res.body;
            ctx.assert(body?.status === 'ok' && body?.database === 'up', '{ "status": "ok", "database": "up" }', res.body);
        },
    },
    {
        id: 'M5-events-search',
        milestone: 5,
        title: 'GET /events searches by title and date range, sorted by startsAt',
        async run(ctx) {
            const tag = ctx.unique('Searchmark');
            // Created out of order on purpose: results must follow startsAt,
            // not creation order.
            const gamma = await createEvent(ctx, {
                title: `${tag} Gamma`,
                startsAt: '2030-06-03T20:00:00.000Z',
            });
            const alpha = await createEvent(ctx, {
                title: `${tag} Alpha`,
                startsAt: '2030-06-01T20:00:00.000Z',
            });
            const beta = await createEvent(ctx, {
                title: `${tag} Beta`,
                startsAt: '2030-06-02T20:00:00.000Z',
            });
            const q = encodeURIComponent(tag);
            // q matches the title case-insensitively, in either direction.
            expectTitles(ctx, await ctx.request('GET', `/events?q=${encodeURIComponent(tag.toUpperCase())}`), [alpha.title, beta.title, gamma.title]);
            // from/to bound startsAt inclusively on both ends.
            expectTitles(ctx, await ctx.request('GET', `/events?q=${q}&from=${encodeURIComponent(beta.startsAt)}&to=${encodeURIComponent(gamma.startsAt)}`), [beta.title, gamma.title]);
            // A window after every matching event is empty, not an error.
            expectTitles(ctx, await ctx.request('GET', `/events?q=${q}&from=2030-06-04T20:00:00.000Z`), []);
            // An invalid date is a 400 in the standard error format.
            expectErrorFormat(ctx, await ctx.request('GET', `/events?q=${q}&from=not-a-date`), 400);
            // Search composes with the existing pagination.
            expectTitles(ctx, await ctx.request('GET', `/events?q=${q}&limit=1&offset=1`), [beta.title]);
        },
    },
];
