import { CheckFailure, describe } from './context.js';
let dayOffset = 0;
/** A valid event payload with a unique title and a later start each call. */
export function eventInput(ctx, overrides = {}) {
    dayOffset += 1;
    const startsAt = new Date(Date.UTC(2030, 0, 1, 20) + dayOffset * 86_400_000).toISOString();
    return {
        title: ctx.unique('Checkpoint event'),
        description: 'Created by the Ticketa checkpoints.',
        venue: 'Teatro Colón',
        startsAt,
        ...overrides,
    };
}
export function isEvent(value) {
    const e = value;
    return (typeof e === 'object' &&
        e !== null &&
        typeof e.id === 'string' &&
        e.id.length > 0 &&
        typeof e.title === 'string' &&
        typeof e.description === 'string' &&
        typeof e.venue === 'string' &&
        typeof e.startsAt === 'string');
}
export async function createEvent(ctx, overrides = {}) {
    const input = eventInput(ctx, overrides);
    const res = await ctx.request('POST', '/events', input, await ctx.writeHeaders());
    ctx.expectStatus(res, 201);
    ctx.assert(isEvent(res.body), 'an Event with a string id', res.body);
    return res.body;
}
/** Same instant, whatever ISO 8601 spelling the API returns. */
export const sameInstant = (a, b) => Date.parse(a) === Date.parse(b);
export function expectArray(ctx, res) {
    ctx.expectStatus(res, 200);
    ctx.assert(Array.isArray(res.body), 'a JSON array', res.body);
    return res.body;
}
const PAGE = 100;
/**
 * Every event, in list order. Pages with limit/offset (M2+); an API that
 * ignores the query (M1) returns the same page twice, which ends the loop.
 */
export async function listAllEvents(ctx) {
    const all = [];
    let previousFirst;
    for (let offset = 0;;) {
        const page = expectArray(ctx, await ctx.request('GET', `/events?limit=${PAGE}&offset=${offset}`));
        const first = page[0]?.id;
        if (page.length === 0 || (offset > 0 && first === previousFirst))
            break;
        previousFirst = first;
        all.push(...page);
        if (page.length < PAGE)
            break;
        offset += page.length;
    }
    return all;
}
export function randomId() {
    return crypto.randomUUID();
}
/** Nest's default error body: `{ statusCode, error, message }`. */
export function expectErrorFormat(ctx, res, status) {
    ctx.expectStatus(res, status);
    const body = res.body;
    const messageOk = typeof body?.message === 'string' ||
        (Array.isArray(body?.message) && body.message.every((m) => typeof m === 'string'));
    if (!body || body.statusCode !== status || typeof body.error !== 'string' || !messageOk) {
        throw new CheckFailure(`error body { "statusCode": ${status}, "error": string, "message": string | string[] }`, describe(res.text || '(empty body)'));
    }
}
