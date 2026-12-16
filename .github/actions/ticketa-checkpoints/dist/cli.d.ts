import type { Report } from './types.js';
export declare const USAGE = "Usage: ticketa-checkpoints <milestone> [--base-url <url>] [--json <file>] [--markdown <file>]\n\nRuns the official Ticketa checkpoints of <milestone> (m1 \u2026 m7) and of every\nearlier milestone against your running API, and lists each check as PASS or\nFAIL with the request, the expected and the actual result.\n\nOptions:\n  --base-url <url>   Your API (default http://localhost:3000)\n  --json <file>      Also write the results as JSON (the GitHub Action uploads it)\n  --markdown <file>  Also write a Markdown summary (for a GitHub job summary)\n  -h, --help         Show this help\n  --version          Show the suite version\n\nExit code: 0 when every check passes, 1 when any fails, 2 for a usage error.\n\nBefore you run them:\n  M4+  your seed creates admin@ticketa.test / Admin123! and organizer@ticketa.test / Organizer123!\n  M6+  start the API with a short hold, e.g. HOLD_TTL_SECONDS=3 (expiry checks wait at most 15 s)\n  M7   start the API with PAYMENTS_MODE=checkpoint and the same STRIPE_WEBHOOK_SECRET\n       exported here (a built-in default is used otherwise: never deploy with it)\n\nExample:\n  npx ticketa-checkpoints m3 --base-url http://localhost:3000";
export type ParsedArgs = {
    kind: 'run';
    target: number;
    milestone: string;
    baseUrl: string;
    json?: string;
    markdown?: string;
} | {
    kind: 'help';
} | {
    kind: 'version';
} | {
    kind: 'error';
    message: string;
};
export declare function parseArgs(argv: string[]): ParsedArgs;
export interface CliDeps {
    stdout: (text: string) => void;
    stderr: (text: string) => void;
    run?: (target: number, baseUrl: string) => Promise<Report>;
}
/** The CLI without process globals: returns the exit code. */
export declare function main(argv: string[], deps: CliDeps): Promise<number>;
