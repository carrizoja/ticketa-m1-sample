import type { CheckContext, HttpResponse } from './types.js';
export interface EventBody {
    id: string;
    title: string;
    description: string;
    venue: string;
    startsAt: string;
    /** Present from M4 on: the organizer who created the event. */
    organizerId?: string;
}
/** A valid event payload with a unique title and a later start each call. */
export declare function eventInput(ctx: CheckContext, overrides?: Partial<EventBody>): {
    id?: string | undefined;
    title: string;
    description: string;
    venue: string;
    startsAt: string;
    organizerId?: string | undefined;
};
export declare function isEvent(value: unknown): value is EventBody;
export declare function createEvent(ctx: CheckContext, overrides?: Partial<EventBody>): Promise<EventBody>;
/** Same instant, whatever ISO 8601 spelling the API returns. */
export declare const sameInstant: (a: string, b: string) => boolean;
export declare function expectArray(ctx: CheckContext, res: HttpResponse): unknown[];
/**
 * Every event, in list order. Pages with limit/offset (M2+); an API that
 * ignores the query (M1) returns the same page twice, which ends the loop.
 */
export declare function listAllEvents(ctx: CheckContext): Promise<EventBody[]>;
export declare function randomId(): string;
/** Nest's default error body: `{ statusCode, error, message }`. */
export declare function expectErrorFormat(ctx: CheckContext, res: HttpResponse, status: number): void;
