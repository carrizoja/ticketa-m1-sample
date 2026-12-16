import { CheckFailure, createContext, UnreachableError } from './context.js';
import { m1Checks } from './milestones/m1.js';
import { m2Checks } from './milestones/m2.js';
import { m3Checks } from './milestones/m3.js';
import { m4Checks } from './milestones/m4.js';
import { m5Checks } from './milestones/m5.js';
import { m6Checks } from './milestones/m6.js';
import { m7Checks } from './milestones/m7.js';
// Cumulative suites (design D10): verifying M<n> runs the checks of
// M1..M<n> in order, so a regression in earlier behavior fails M<n>.
const SUITES = {
    1: m1Checks,
    2: m2Checks,
    3: m3Checks,
    4: m4Checks,
    5: m5Checks,
    6: m6Checks,
    7: m7Checks,
};
export const AVAILABLE_MILESTONES = Object.keys(SUITES).map(Number);
/** `m2`, `M2` or `2` → 2. */
export function parseMilestone(value) {
    const match = /^m?(\d+)$/i.exec(value.trim());
    const n = match ? Number(match[1]) : NaN;
    if (!SUITES[n]) {
        const known = AVAILABLE_MILESTONES.map((m) => `m${m}`).join(', ');
        throw new Error(`Unknown milestone "${value}". Available: ${known}.`);
    }
    return n;
}
export function checksFor(target) {
    return AVAILABLE_MILESTONES.filter((m) => m <= target).flatMap((m) => SUITES[m]);
}
/** Runs checks one after another; a failing check never stops the rest. */
export async function runChecks(checks, options) {
    const results = [];
    for (const check of checks) {
        const tracker = {};
        const ctx = createContext(options, tracker);
        const base = { id: check.id, milestone: check.milestone, title: check.title };
        try {
            await check.run(ctx);
            results.push({ ...base, status: 'passed' });
        }
        catch (error) {
            const failure = { ...base, status: 'failed', request: tracker.lastRequest };
            if (error instanceof CheckFailure) {
                failure.expected = error.expected;
                failure.actual = error.actual;
            }
            else if (error instanceof UnreachableError) {
                failure.expected = 'a response from the API';
                failure.actual = error.message;
            }
            else {
                failure.expected = 'the check to run without errors';
                failure.actual = error instanceof Error ? error.message : String(error);
            }
            results.push(failure);
        }
    }
    const passed = results.filter((r) => r.status === 'passed').length;
    return {
        target: options.target,
        baseUrl: options.baseUrl,
        passed,
        failed: results.length - passed,
        results,
    };
}
export function runCheckpoints(milestone, baseUrl) {
    const target = typeof milestone === 'number' ? milestone : parseMilestone(milestone);
    return runChecks(checksFor(target), { baseUrl, target });
}
/** Human-readable report: one line per check, details under failures. */
export function formatReport(report) {
    const lines = [`Ticketa checkpoints M${report.target} against ${report.baseUrl}`, ''];
    for (const result of report.results) {
        lines.push(`${result.status === 'passed' ? 'PASS' : 'FAIL'}  ${result.id}  ${result.title}`);
        if (result.status === 'failed') {
            if (result.request)
                lines.push(`      request:  ${result.request}`);
            lines.push(`      expected: ${result.expected}`);
            lines.push(`      actual:   ${result.actual}`);
        }
    }
    lines.push('', `${report.passed} passed, ${report.failed} failed`);
    return lines.join('\n');
}
