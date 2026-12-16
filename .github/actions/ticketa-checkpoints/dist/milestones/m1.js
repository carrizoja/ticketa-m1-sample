import { createEvent, eventInput, isEvent, listAllEvents, randomId, sameInstant, } from '../fixtures.js';
// M1 v0.1 contract: health check and in-memory events CRUD.
export const m1Checks = [
    {
        id: 'M1-health',
        milestone: 1,
        title: 'GET /health answers 200 { "status": "ok" }',
        async run(ctx) {
            const res = await ctx.request('GET', '/health');
            ctx.expectStatus(res, 200);
            ctx.assert(res.body?.status === 'ok', 'body { "status": "ok" }', res.text);
        },
    },
    {
        id: 'M1-create-event',
        milestone: 1,
        title: 'POST /events creates an event with a generated id',
        async run(ctx) {
            const input = eventInput(ctx);
            const res = await ctx.request('POST', '/events', input, await ctx.writeHeaders());
            ctx.expectStatus(res, 201);
            ctx.assert(isEvent(res.body), 'an Event with a string id', res.body);
            const event = res.body;
            ctx.assert(event.title === input.title &&
                event.description === input.description &&
                event.venue === input.venue &&
                sameInstant(event.startsAt, input.startsAt), `the submitted fields ${JSON.stringify(input)}`, event);
        },
    },
    {
        id: 'M1-get-event',
        milestone: 1,
        title: 'GET /events/:id returns the event',
        async run(ctx) {
            const created = await createEvent(ctx);
            const res = await ctx.request('GET', `/events/${created.id}`);
            ctx.expectStatus(res, 200);
            const event = res.body;
            ctx.assert(isEvent(event) && event.id === created.id && event.title === created.title, `event ${created.id} titled "${created.title}"`, res.body);
        },
    },
    {
        id: 'M1-list-events',
        milestone: 1,
        title: 'GET /events lists events in creation order',
        async run(ctx) {
            const first = await createEvent(ctx);
            const second = await createEvent(ctx);
            const ids = (await listAllEvents(ctx)).map((e) => e.id);
            const a = ids.indexOf(first.id);
            const b = ids.indexOf(second.id);
            ctx.assert(a !== -1 && b !== -1, `both new events (${first.id}, ${second.id}) in the list`, `${ids.length} events without them`);
            ctx.assert(a < b, `${first.id} listed before ${second.id}`, `positions ${a} and ${b}`);
        },
    },
    {
        id: 'M1-update-event',
        milestone: 1,
        title: 'PATCH /events/:id updates only the fields sent',
        async run(ctx) {
            const created = await createEvent(ctx);
            const title = ctx.unique('Renamed event');
            const res = await ctx.request('PATCH', `/events/${created.id}`, { title }, await ctx.writeHeaders());
            ctx.expectStatus(res, 200);
            const updated = res.body;
            ctx.assert(updated?.title === title && updated.venue === created.venue && updated.description === created.description, `title "${title}" with venue and description unchanged`, res.body);
            const after = await ctx.request('GET', `/events/${created.id}`);
            ctx.expectStatus(after, 200);
            ctx.assert(after.body?.title === title, `GET to show title "${title}"`, after.body);
        },
    },
    {
        id: 'M1-delete-event',
        milestone: 1,
        title: 'DELETE /events/:id answers 204 and the event is gone',
        async run(ctx) {
            const created = await createEvent(ctx);
            const res = await ctx.request('DELETE', `/events/${created.id}`, undefined, await ctx.writeHeaders());
            ctx.expectStatus(res, 204);
            ctx.assert(res.text === '', 'an empty body', res.text);
            const after = await ctx.request('GET', `/events/${created.id}`);
            ctx.expectStatus(after, 404);
        },
    },
    {
        id: 'M1-unknown-event',
        milestone: 1,
        title: 'GET, PATCH and DELETE on an unknown event answer 404',
        async run(ctx) {
            const id = randomId();
            ctx.expectStatus(await ctx.request('GET', `/events/${id}`), 404);
            const headers = await ctx.writeHeaders();
            ctx.expectStatus(await ctx.request('PATCH', `/events/${id}`, { title: 'Nobody' }, headers), 404);
            ctx.expectStatus(await ctx.request('DELETE', `/events/${id}`, undefined, headers), 404);
        },
    },
];
