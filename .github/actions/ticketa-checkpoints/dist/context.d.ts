import type { CheckContext, HttpResponse } from './types.js';
/** A failed expectation inside a check; carries the expected/actual pair. */
export declare class CheckFailure extends Error {
    readonly expected: string;
    readonly actual: string;
    constructor(expected: string, actual: string);
}
/** The API could not be reached at all (connection refused, DNS, timeout). */
export declare class UnreachableError extends Error {
}
export declare function truncate(value: string): string;
export declare function describe(value: unknown): string;
export declare function describeResponse(res: HttpResponse): string;
export interface Tracker {
    lastRequest?: string;
}
export declare function createContext(options: {
    baseUrl: string;
    target: number;
}, tracker: Tracker): CheckContext;
