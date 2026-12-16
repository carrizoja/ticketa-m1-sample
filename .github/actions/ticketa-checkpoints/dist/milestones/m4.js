import { eventInput, expectErrorFormat, randomId } from '../fixtures.js';
// M4 v0.4 contract: sign-up, login with JWT access tokens, and
// organizer/attendee/admin roles on event writes. All GET routes stay
// public; the M1-M3 checks above already cover them (and, from M4 on,
// send the seeded organizer's token on writes via ctx.writeHeaders()).
const ADMIN = { email: 'admin@ticketa.test', password: 'Admin123!' };
const ORGANIZER = { email: 'organizer@ticketa.test', password: 'Organizer123!' };
const ROLES = ['organizer', 'attendee', 'admin'];
const isUser = (value) => {
    const user = value;
    if (!user || typeof user !== 'object')
        return false;
    return (typeof user.id === 'string' &&
        user.id.length > 0 &&
        typeof user.email === 'string' &&
        typeof user.name === 'string' &&
        ROLES.includes(user.role));
};
function assertNoPassword(ctx, body) {
    const record = body;
    ctx.assert(!('password' in record) && !('passwordHash' in record), 'a user without a password or passwordHash', body);
}
function expectUser(ctx, res, role) {
    ctx.assert(isUser(res.body), `a User { id, email, name, role: "${role}" }`, res.body);
    const user = res.body;
    ctx.assert(user.role === role, `role "${role}"`, user.role);
    assertNoPassword(ctx, user);
    return user;
}
const bearer = (token) => ({ Authorization: `Bearer ${token}` });
async function signupUser(ctx) {
    const input = {
        email: `checkpoint-${randomId()}@ticketa.test`,
        password: 'Checkpoint123!',
        name: 'Checkpoint User',
    };
    const res = await ctx.request('POST', '/auth/signup', input);
    ctx.expectStatus(res, 201);
    expectUser(ctx, res, 'attendee');
    return input;
}
async function loginToken(ctx, email, password) {
    const res = await ctx.request('POST', '/auth/login', { email, password });
    ctx.expectStatus(res, 200);
    const body = res.body;
    ctx.assert(typeof body.accessToken === 'string' &&
        body.accessToken.length > 0 &&
        body.tokenType === 'Bearer' &&
        typeof body.expiresIn === 'number' &&
        body.expiresIn > 0, '{ "accessToken": string, "tokenType": "Bearer", "expiresIn": number > 0 }', res.body);
    return body.accessToken;
}
export const m4Checks = [
    {
        id: 'M4-signup',
        milestone: 4,
        title: 'POST /auth/signup creates an attendee and rejects invalid input and duplicates',
        async run(ctx) {
            const input = {
                email: `checkpoint-${randomId()}@ticketa.test`,
                password: 'Checkpoint123!',
                name: 'Checkpoint User',
            };
            const created = await ctx.request('POST', '/auth/signup', input);
            ctx.expectStatus(created, 201);
            const user = expectUser(ctx, created, 'attendee');
            ctx.assert(user.email === input.email && user.name === input.name, `the submitted { email, name } ${JSON.stringify({ email: input.email, name: input.name })}`, user);
            expectErrorFormat(ctx, await ctx.request('POST', '/auth/signup', { ...input, email: 'not-an-email' }), 400);
            expectErrorFormat(ctx, await ctx.request('POST', '/auth/signup', { ...input, email: `other-${randomId()}@ticketa.test`, password: 'short' }), 400);
            expectErrorFormat(ctx, await ctx.request('POST', '/auth/signup', input), 409);
            // A sign-up that tries to pick its own role must not become an admin:
            // the API either rejects the unknown field (400) or ignores it and
            // still creates a plain attendee.
            const injected = await ctx.request('POST', '/auth/signup', {
                email: `inject-${randomId()}@ticketa.test`,
                password: 'Checkpoint123!',
                name: 'Checkpoint User',
                role: 'admin',
            });
            if (injected.status === 201) {
                expectUser(ctx, injected, 'attendee');
            }
            else {
                expectErrorFormat(ctx, injected, 400);
            }
        },
    },
    {
        id: 'M4-login',
        milestone: 4,
        title: 'POST /auth/login issues a Bearer token for the seeded organizer and refuses bad credentials',
        async run(ctx) {
            await loginToken(ctx, ORGANIZER.email, ORGANIZER.password);
            expectErrorFormat(ctx, await ctx.request('POST', '/auth/login', { email: ORGANIZER.email, password: 'WrongPass123!' }), 401);
            expectErrorFormat(ctx, await ctx.request('POST', '/auth/login', {
                email: `nobody-${randomId()}@ticketa.test`,
                password: 'Checkpoint123!',
            }), 401);
        },
    },
    {
        id: 'M4-me',
        milestone: 4,
        title: 'GET /me returns the current user and refuses missing or invalid tokens',
        async run(ctx) {
            const token = await loginToken(ctx, ORGANIZER.email, ORGANIZER.password);
            const me = await ctx.request('GET', '/me', undefined, bearer(token));
            ctx.expectStatus(me, 200);
            const user = expectUser(ctx, me, 'organizer');
            ctx.assert(user.email === ORGANIZER.email, `email "${ORGANIZER.email}"`, user.email);
            expectErrorFormat(ctx, await ctx.request('GET', '/me'), 401);
            expectErrorFormat(ctx, await ctx.request('GET', '/me', undefined, bearer('not-a-token')), 401);
            // A tampered token (one flipped character inside the signature) is
            // rejected too, not just structurally invalid ones.
            const at = token.length >> 1;
            const tampered = token.slice(0, at) + (token[at] === 'A' ? 'B' : 'A') + token.slice(at + 1);
            expectErrorFormat(ctx, await ctx.request('GET', '/me', undefined, bearer(tampered)), 401);
        },
    },
    {
        id: 'M4-create-event-roles',
        milestone: 4,
        title: 'POST /events needs an organizer or admin token and records organizerId',
        async run(ctx) {
            expectErrorFormat(ctx, await ctx.request('POST', '/events', eventInput(ctx)), 401);
            const attendee = await signupUser(ctx);
            const attendeeToken = await loginToken(ctx, attendee.email, attendee.password);
            expectErrorFormat(ctx, await ctx.request('POST', '/events', eventInput(ctx), bearer(attendeeToken)), 403);
            const organizerToken = await loginToken(ctx, ORGANIZER.email, ORGANIZER.password);
            const organizer = expectUser(ctx, await ctx.request('GET', '/me', undefined, bearer(organizerToken)), 'organizer');
            const created = await ctx.request('POST', '/events', eventInput(ctx), bearer(organizerToken));
            ctx.expectStatus(created, 201);
            const event = created.body;
            ctx.assert(event.organizerId === organizer.id, `organizerId "${organizer.id}" (the event's organizer)`, event.organizerId);
            // organizerId comes from the token, never from the body: sending one
            // is an unknown property (400, as in M2).
            expectErrorFormat(ctx, await ctx.request('POST', '/events', { ...eventInput(ctx), organizerId: randomId() }, bearer(organizerToken)), 400);
            // An admin may create events too, and is recorded as their organizer.
            const adminToken = await loginToken(ctx, ADMIN.email, ADMIN.password);
            const admin = expectUser(ctx, await ctx.request('GET', '/me', undefined, bearer(adminToken)), 'admin');
            const adminCreated = await ctx.request('POST', '/events', eventInput(ctx), bearer(adminToken));
            ctx.expectStatus(adminCreated, 201);
            ctx.assert(adminCreated.body.organizerId === admin.id, `organizerId "${admin.id}" (the admin)`, adminCreated.body.organizerId);
        },
    },
    {
        id: 'M4-event-ownership',
        milestone: 4,
        title: 'PATCH and DELETE /events/:id belong to the event organizer or an admin',
        async run(ctx) {
            const organizerToken = await loginToken(ctx, ORGANIZER.email, ORGANIZER.password);
            const created = await ctx.request('POST', '/events', eventInput(ctx), bearer(organizerToken));
            ctx.expectStatus(created, 201);
            const event = created.body;
            const attendee = await signupUser(ctx);
            const attendeeToken = await loginToken(ctx, attendee.email, attendee.password);
            expectErrorFormat(ctx, await ctx.request('PATCH', `/events/${event.id}`, { title: 'Hijacked' }, bearer(attendeeToken)), 403);
            expectErrorFormat(ctx, await ctx.request('DELETE', `/events/${event.id}`, undefined, bearer(attendeeToken)), 403);
            // Another organizer is still not this event's organizer.
            const adminToken = await loginToken(ctx, ADMIN.email, ADMIN.password);
            const other = await signupUser(ctx);
            const otherBefore = await loginToken(ctx, other.email, other.password);
            const otherMe = await ctx.request('GET', '/me', undefined, bearer(otherBefore));
            ctx.expectStatus(otherMe, 200);
            const promoted = await ctx.request('PATCH', `/users/${otherMe.body.id}/role`, { role: 'organizer' }, bearer(adminToken));
            ctx.expectStatus(promoted, 200);
            const otherToken = await loginToken(ctx, other.email, other.password);
            expectErrorFormat(ctx, await ctx.request('PATCH', `/events/${event.id}`, { title: 'Hijacked' }, bearer(otherToken)), 403);
            expectErrorFormat(ctx, await ctx.request('DELETE', `/events/${event.id}`, undefined, bearer(otherToken)), 403);
            // The owner can update; an admin can update and delete any event.
            const title = ctx.unique('Owner rename');
            const renamed = await ctx.request('PATCH', `/events/${event.id}`, { title }, bearer(organizerToken));
            ctx.expectStatus(renamed, 200);
            ctx.assert(renamed.body?.title === title, `title "${title}"`, renamed.body);
            const adminRenamed = await ctx.request('PATCH', `/events/${event.id}`, { title: ctx.unique('Admin rename') }, bearer(adminToken));
            ctx.expectStatus(adminRenamed, 200);
            ctx.expectStatus(await ctx.request('DELETE', `/events/${event.id}`, undefined, bearer(adminToken)), 204);
        },
    },
    {
        id: 'M4-role-patch',
        milestone: 4,
        title: 'PATCH /users/:id/role is admin-only and updates the role',
        async run(ctx) {
            const target = await signupUser(ctx);
            const targetToken = await loginToken(ctx, target.email, target.password);
            const me = await ctx.request('GET', '/me', undefined, bearer(targetToken));
            ctx.expectStatus(me, 200);
            const targetId = me.body.id;
            const body = { role: 'organizer' };
            expectErrorFormat(ctx, await ctx.request('PATCH', `/users/${targetId}/role`, body), 401);
            expectErrorFormat(ctx, await ctx.request('PATCH', `/users/${targetId}/role`, body, bearer(targetToken)), 403);
            const organizerToken = await loginToken(ctx, ORGANIZER.email, ORGANIZER.password);
            expectErrorFormat(ctx, await ctx.request('PATCH', `/users/${targetId}/role`, body, bearer(organizerToken)), 403);
            const adminToken = await loginToken(ctx, ADMIN.email, ADMIN.password);
            expectErrorFormat(ctx, await ctx.request('PATCH', `/users/${randomId()}/role`, body, bearer(adminToken)), 404);
            expectErrorFormat(ctx, await ctx.request('PATCH', `/users/${targetId}/role`, { role: 'superuser' }, bearer(adminToken)), 400);
            const updated = await ctx.request('PATCH', `/users/${targetId}/role`, body, bearer(adminToken));
            ctx.expectStatus(updated, 200);
            const user = expectUser(ctx, updated, 'organizer');
            ctx.assert(user.id === targetId, `the updated user ${targetId}`, user.id);
            const after = await ctx.request('GET', '/me', undefined, bearer(await loginToken(ctx, target.email, target.password)));
            ctx.expectStatus(after, 200);
            ctx.assert(after.body?.role === 'organizer', 'role "organizer" after login', after.body);
        },
    },
];
