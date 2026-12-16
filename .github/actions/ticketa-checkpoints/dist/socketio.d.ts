export type Packet = {
    kind: 'open';
} | {
    kind: 'ping';
} | {
    kind: 'connect';
    nsp: string;
} | {
    kind: 'connect_error';
    nsp: string;
    data: unknown;
} | {
    kind: 'event';
    nsp: string;
    name: string;
    data: unknown;
} | {
    kind: 'ack';
    nsp: string;
    id: number;
    data: unknown[];
} | {
    kind: 'other';
};
export declare const encodeConnect: (nsp: string) => string;
export declare const encodePong: () => string;
export declare function encodeEvent(nsp: string, name: string, data: unknown, ackId?: number): string;
/** Decodes one Engine.IO frame carrying (at most) one Socket.IO packet. */
export declare function decodePacket(frame: string): Packet;
export interface ReceivedEvent {
    name: string;
    data: unknown;
}
export interface SocketIoClient {
    /** Emits `name` and resolves with the server's acknowledgement arguments. */
    emitWithAck(name: string, data: unknown, timeoutMs?: number): Promise<unknown[]>;
    /** Resolves with the first event (already received or upcoming) matching. */
    waitFor(predicate: (event: ReceivedEvent) => boolean, timeoutMs?: number): Promise<ReceivedEvent>;
    readonly events: ReceivedEvent[];
    close(): void;
}
/** Connects to `nsp` on the Socket.IO server behind `baseUrl` (http/https). */
export declare function connectSocketIo(baseUrl: string, nsp: string, timeoutMs?: number): Promise<SocketIoClient>;
