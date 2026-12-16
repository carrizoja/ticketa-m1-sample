import { SUITE_NAME, suiteVersion } from './version.js';
export function toResultsJson(report, timing) {
    return {
        schema: 'ticketa-checkpoints/results@1',
        suite: { name: SUITE_NAME, version: suiteVersion() },
        milestone: `m${report.target}`,
        target: report.target,
        baseUrl: report.baseUrl,
        startedAt: timing.startedAt.toISOString(),
        finishedAt: timing.finishedAt.toISOString(),
        durationMs: timing.finishedAt.getTime() - timing.startedAt.getTime(),
        passed: report.passed,
        failed: report.failed,
        results: report.results,
    };
}
const cell = (text) => text.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
const code = (text) => `\`${text.replace(/`/g, "'")}\``;
/** GitHub job summary (`--markdown`): one table row per check, details per failure. */
export function formatMarkdown(report) {
    const total = report.passed + report.failed;
    const headline = report.failed === 0 ? `all ${total} passed` : `${report.failed} failed`;
    const lines = [
        `## Ticketa checkpoints M${report.target}: ${headline}`,
        '',
        `Suite ${SUITE_NAME}@${suiteVersion()} against ${code(report.baseUrl)}: ${report.passed} passed, ${report.failed} failed.`,
        '',
        '| | Check | What it checks |',
        '|---|---|---|',
        ...report.results.map((r) => `| ${r.status === 'passed' ? '✅' : '❌'} | ${code(r.id)} | ${cell(r.title)} |`),
    ];
    const failures = report.results.filter((r) => r.status === 'failed');
    if (failures.length > 0) {
        lines.push('', '### Failures');
        for (const r of failures) {
            lines.push('', `#### ${code(r.id)} ${cell(r.title)}`, '');
            if (r.request)
                lines.push(`- **Request:** ${code(r.request)}`);
            lines.push(`- **Expected:** ${r.expected ?? ''}`, `- **Actual:** ${r.actual ?? ''}`);
        }
    }
    return `${lines.join('\n')}\n`;
}
