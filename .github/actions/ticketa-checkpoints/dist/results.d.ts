import type { Report } from './types.js';
/**
 * The results file (`--json`). The GitHub Action uploads it as the
 * `ticketa-checkpoints-<m>` artifact; milestone verification reads the
 * suite version and counts from it.
 */
export interface ResultsJson extends Report {
    schema: 'ticketa-checkpoints/results@1';
    suite: {
        name: string;
        version: string;
    };
    milestone: string;
    startedAt: string;
    finishedAt: string;
    durationMs: number;
}
export declare function toResultsJson(report: Report, timing: {
    startedAt: Date;
    finishedAt: Date;
}): ResultsJson;
/** GitHub job summary (`--markdown`): one table row per check, details per failure. */
export declare function formatMarkdown(report: Report): string;
