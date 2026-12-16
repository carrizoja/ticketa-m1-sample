const MAX_DETAIL = 400;
const REQUEST_TIMEOUT_MS = 10_000;
/** A failed expectation inside a check; carries the expected/actual pair. */
export class CheckFailure extends Error {
    expected;
    actual;
    constructor(expected, actual) {
        super(`expected ${expected}, got ${actual}`);
        this.expected = expected;
        this.actual = actual;
    }
}
/** The API could not be reached at all (connection refused, DNS, timeout). */
export class UnreachableError extends Error {
}
export function truncate(value) {
    return value.length > MAX_DETAIL ? `${value.slice(0, MAX_DETAIL)}…` : value;
}
export function describe(value) {
    if (typeof value === 'string')
        return truncate(value);
    return truncate(JSON.stringify(value) ?? String(value));
}
export function describeResponse(res) {
    return `status ${res.status}${res.text ? ` ${truncate(res.text)}` : ''}`;
}
let runCounter = 0;
// The seeded organizer (m4.yaml contract) whose token authorizes event
// writes from M4 on. The token is cached per API base URL for the whole
// run, so the checks log in once, not once per check.
const SEEDED_ORGANIZER = { email: 'organizer@ticketa.test', password: 'Organizer123!' };
const writeTokenCache = new Map();
export function createContext(options, tracker) {
    const baseUrl = options.baseUrl.replace(/\/+$/, '');
    const runId = `${Date.now().toString(36)}${(runCounter++).toString(36)}`;
    let uniqueCounter = 0;
    const ctx = {
        baseUrl,
        target: options.target,
        async request(method, path, body, headers = {}) {
            tracker.lastRequest = `${method} ${path}${body === undefined ? '' : ` ${describe(body)}`}`;
            let res;
            try {
                res = await fetch(`${baseUrl}${path}`, {
                    method,
                    headers: {
                        Accept: 'application/json',
                        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
                        ...headers,
                    },
                    body: body === undefined ? undefined : JSON.stringify(body),
                    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
                });
            }
            catch (error) {
                const cause = error instanceof Error ? error.cause?.message ?? error.message : String(error);
                throw new UnreachableError(`Could not reach the API at ${baseUrl} (${cause})`);
            }
            const text = await res.text();
            let parsed;
            try {
                parsed = text ? JSON.parse(text) : undefined;
            }
            catch {
                parsed = undefined;
            }
            return { status: res.status, body: parsed, text, headers: res.headers };
        },
        async writeHeaders() {
            if (options.target < 4)
                return {};
            const cached = writeTokenCache.get(baseUrl);
            if (cached)
                return { Authorization: `Bearer ${cached}` };
            const res = await ctx.request('POST', '/auth/login', SEEDED_ORGANIZER);
            const token = res.body?.accessToken;
            if (res.status !== 200 || typeof token !== 'string' || token.length === 0) {
                throw new CheckFailure('POST /auth/login as the seeded organizer (organizer@ticketa.test) to return 200 { "accessToken": string }', describeResponse(res));
            }
            writeTokenCache.set(baseUrl, token);
            return { Authorization: `Bearer ${token}` };
        },
        unique(prefix) {
            uniqueCounter += 1;
            return `${prefix} ${runId}-${uniqueCounter}`;
        },
        expectStatus(res, status) {
            if (res.status !== status)
                throw new CheckFailure(`status ${status}`, describeResponse(res));
        },
        assert(condition, expected, actual) {
            if (!condition)
                throw new CheckFailure(expected, describe(actual));
        },
    };
    return ctx;
}
