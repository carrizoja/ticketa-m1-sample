// A minimal Socket.IO client over Node's built-in WebSocket (Node 22+),
// enough for the M7 availability checkpoint: connect to one namespace,
// emit with an acknowledgement, collect events, answer pings. It speaks
// Engine.IO v4 directly on the websocket transport, so the checkpoint
// package needs no dependencies.
const prefix = (nsp) => (nsp === '/' ? '' : `${nsp},`);
export const encodeConnect = (nsp) => `40${prefix(nsp)}`;
export const encodePong = () => '3';
export function encodeEvent(nsp, name, data, ackId) {
    return `42${prefix(nsp)}${ackId ?? ''}${JSON.stringify([name, data])}`;
}
function parseJson(text) {
    try {
        return text ? JSON.parse(text) : undefined;
    }
    catch {
        return undefined;
    }
}
/** Decodes one Engine.IO frame carrying (at most) one Socket.IO packet. */
export function decodePacket(frame) {
    if (frame.startsWith('0'))
        return { kind: 'open' };
    if (frame === '2')
        return { kind: 'ping' };
    const match = /^4([0-6])(\/[^,]*,)?(\d*)([\s\S]*)$/.exec(frame);
    if (!match)
        return { kind: 'other' };
    const [, type, nspPart, idPart, rest] = match;
    const nsp = nspPart ? nspPart.slice(0, -1) : '/';
    const body = parseJson(rest);
    switch (type) {
        case '0':
            return { kind: 'connect', nsp };
        case '4':
            return { kind: 'connect_error', nsp, data: body };
        case '2':
            if (Array.isArray(body) && typeof body[0] === 'string') {
                return { kind: 'event', nsp, name: body[0], data: body[1] };
            }
            return { kind: 'other' };
        case '3':
            if (idPart && Array.isArray(body))
                return { kind: 'ack', nsp, id: Number(idPart), data: body };
            return { kind: 'other' };
        default:
            return { kind: 'other' };
    }
}
const DEFAULT_TIMEOUT_MS = 10_000;
function withTimeout(promise, ms, what) {
    let timer;
    return Promise.race([
        promise,
        new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms waiting for ${what}`)), ms);
        }),
    ]).finally(() => clearTimeout(timer));
}
/** Connects to `nsp` on the Socket.IO server behind `baseUrl` (http/https). */
export async function connectSocketIo(baseUrl, nsp, timeoutMs = DEFAULT_TIMEOUT_MS) {
    const url = `${baseUrl.replace(/^http/, 'ws')}/socket.io/?EIO=4&transport=websocket`;
    const ws = new WebSocket(url);
    const events = [];
    const acks = new Map();
    const watchers = new Set();
    let nextAckId = 0;
    const connected = new Promise((resolve, reject) => {
        ws.addEventListener('error', () => reject(new Error(`WebSocket error connecting to ${url}`)));
        ws.addEventListener('close', (event) => reject(new Error(`WebSocket closed before connecting to ${nsp} (code ${event.code})`)));
        ws.addEventListener('message', (message) => {
            const packet = decodePacket(String(message.data));
            switch (packet.kind) {
                case 'open':
                    ws.send(encodeConnect(nsp));
                    break;
                case 'ping':
                    ws.send(encodePong());
                    break;
                case 'connect':
                    if (packet.nsp === nsp)
                        resolve();
                    break;
                case 'connect_error':
                    reject(new Error(`namespace ${nsp} refused the connection: ${JSON.stringify(packet.data)}`));
                    break;
                case 'event':
                    if (packet.nsp !== nsp)
                        break;
                    {
                        const event = { name: packet.name, data: packet.data };
                        events.push(event);
                        for (const watcher of watchers) {
                            if (watcher.predicate(event)) {
                                watchers.delete(watcher);
                                watcher.resolve(event);
                            }
                        }
                    }
                    break;
                case 'ack':
                    acks.get(packet.id)?.(packet.data);
                    acks.delete(packet.id);
                    break;
                default:
                    break;
            }
        });
    });
    try {
        await withTimeout(connected, timeoutMs, `a Socket.IO connection to ${nsp} at ${url}`);
    }
    catch (error) {
        ws.close();
        throw error;
    }
    return {
        events,
        emitWithAck(name, data, ms = timeoutMs) {
            const id = nextAckId++;
            const acked = new Promise((resolve) => acks.set(id, resolve));
            ws.send(encodeEvent(nsp, name, data, id));
            return withTimeout(acked, ms, `an acknowledgement of "${name}"`);
        },
        waitFor(predicate, ms = timeoutMs) {
            const seen = events.find(predicate);
            if (seen)
                return Promise.resolve(seen);
            let watcher;
            const found = new Promise((resolve) => {
                watcher = { predicate, resolve };
                watchers.add(watcher);
            });
            return withTimeout(found, ms, 'a matching Socket.IO event').finally(() => {
                if (watcher)
                    watchers.delete(watcher);
            });
        },
        close() {
            ws.close();
        },
    };
}
