import { mkdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { formatMarkdown, toResultsJson } from './results.js';
import { formatReport, parseMilestone, runCheckpoints } from './runner.js';
import { suiteVersion } from './version.js';
export const USAGE = `Usage: ticketa-checkpoints <milestone> [--base-url <url>] [--json <file>] [--markdown <file>]

Runs the official Ticketa checkpoints of <milestone> (m1 … m7) and of every
earlier milestone against your running API, and lists each check as PASS or
FAIL with the request, the expected and the actual result.

Options:
  --base-url <url>   Your API (default http://localhost:3000)
  --json <file>      Also write the results as JSON (the GitHub Action uploads it)
  --markdown <file>  Also write a Markdown summary (for a GitHub job summary)
  -h, --help         Show this help
  --version          Show the suite version

Exit code: 0 when every check passes, 1 when any fails, 2 for a usage error.

Before you run them:
  M4+  your seed creates admin@ticketa.test / Admin123! and organizer@ticketa.test / Organizer123!
  M6+  start the API with a short hold, e.g. HOLD_TTL_SECONDS=3 (expiry checks wait at most 15 s)
  M7   start the API with PAYMENTS_MODE=checkpoint and the same STRIPE_WEBHOOK_SECRET
       exported here (a built-in default is used otherwise: never deploy with it)

Example:
  npx ticketa-checkpoints m3 --base-url http://localhost:3000`;
const DEFAULT_BASE_URL = 'http://localhost:3000';
const VALUE_OPTIONS = new Set(['--base-url', '--json', '--markdown']);
export function parseArgs(argv) {
    const values = {};
    const positional = [];
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '-h' || arg === '--help')
            return { kind: 'help' };
        if (arg === '--version')
            return { kind: 'version' };
        if (arg.startsWith('--')) {
            const eq = arg.indexOf('=');
            const name = eq === -1 ? arg : arg.slice(0, eq);
            if (!VALUE_OPTIONS.has(name))
                return { kind: 'error', message: `Unknown option ${name}` };
            const value = eq === -1 ? argv[++i] : arg.slice(eq + 1);
            if (value === undefined || value === '' || (eq === -1 && value.startsWith('--'))) {
                return { kind: 'error', message: `${name} needs a value` };
            }
            values[name] = value;
        }
        else {
            positional.push(arg);
        }
    }
    if (positional.length === 0) {
        return { kind: 'error', message: 'Name a milestone, for example: ticketa-checkpoints m1' };
    }
    if (positional.length > 1)
        return { kind: 'error', message: `Unexpected argument "${positional[1]}"` };
    let target;
    try {
        target = parseMilestone(positional[0]);
    }
    catch (error) {
        return { kind: 'error', message: error.message };
    }
    const baseUrl = values['--base-url'] ?? DEFAULT_BASE_URL;
    if (!/^https?:\/\/[^/\s]+/i.test(baseUrl)) {
        return { kind: 'error', message: '--base-url must be an http(s) URL, like http://localhost:3000' };
    }
    return {
        kind: 'run',
        target,
        milestone: `m${target}`,
        baseUrl,
        ...(values['--json'] ? { json: values['--json'] } : {}),
        ...(values['--markdown'] ? { markdown: values['--markdown'] } : {}),
    };
}
async function writeOutput(file, content) {
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, content);
}
/** The CLI without process globals: returns the exit code. */
export async function main(argv, deps) {
    const args = parseArgs(argv);
    switch (args.kind) {
        case 'help':
            deps.stdout(`${USAGE}\n`);
            return 0;
        case 'version':
            deps.stdout(`${suiteVersion()}\n`);
            return 0;
        case 'error':
            deps.stderr(`${args.message}\n\n${USAGE}\n`);
            return 2;
        case 'run': {
            const run = deps.run ?? runCheckpoints;
            const startedAt = new Date();
            const report = await run(args.target, args.baseUrl);
            const finishedAt = new Date();
            deps.stdout(`${formatReport(report)}\n`);
            if (args.json) {
                await writeOutput(args.json, `${JSON.stringify(toResultsJson(report, { startedAt, finishedAt }), null, 2)}\n`);
            }
            if (args.markdown)
                await writeOutput(args.markdown, formatMarkdown(report));
            return report.failed === 0 ? 0 : 1;
        }
    }
}
