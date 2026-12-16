import type { Check, Report } from './types.js';
export declare const AVAILABLE_MILESTONES: number[];
/** `m2`, `M2` or `2` → 2. */
export declare function parseMilestone(value: string): number;
export declare function checksFor(target: number): Check[];
/** Runs checks one after another; a failing check never stops the rest. */
export declare function runChecks(checks: Check[], options: {
    baseUrl: string;
    target: number;
}): Promise<Report>;
export declare function runCheckpoints(milestone: string | number, baseUrl: string): Promise<Report>;
/** Human-readable report: one line per check, details under failures. */
export declare function formatReport(report: Report): string;
