import type { Check, CheckContext, HttpResponse } from '../types.js';
export interface SeatBody {
    id: string;
    status: string;
}
export interface ReservationBody {
    id: string;
    seatId: string;
    eventId: string;
    userId: string;
    status: string;
    expiresAt: string;
}
export declare const bearer: (token: string) => Record<string, string>;
export declare function loginToken(ctx: CheckContext, email: string, password: string): Promise<string>;
export declare function signupToken(ctx: CheckContext): Promise<{
    token: string;
    userId: string;
}>;
export declare function seededSeats(ctx: CheckContext): Promise<{
    eventId: string;
    seats: SeatBody[];
}>;
export declare function availableSeat(ctx: CheckContext): Promise<{
    eventId: string;
    seat: SeatBody;
}>;
export declare function seatStatus(ctx: CheckContext, eventId: string, seatId: string): Promise<string>;
export declare function expectMessage(ctx: CheckContext, res: HttpResponse, status: number, message: string): void;
export declare const sleep: (ms: number) => Promise<void>;
export declare const m6Checks: Check[];
