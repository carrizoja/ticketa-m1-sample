#!/usr/bin/env bash
# Runs the checkpoint CLI, adds its Markdown report to the job summary and
# exposes the counts as step outputs. Exits with the CLI's exit code, so a
# failing check fails the job.
set -uo pipefail

results="${RESULTS_DIR:?RESULTS_DIR is not set}"
package="${INPUT_PACKAGE:-ticketa-checkpoints@1}"

npx --yes "$package" "${MILESTONE:?MILESTONE is not set}" \
  --base-url "${INPUT_BASE_URL:-http://localhost:3000}" \
  --json "$results/results.json" \
  --markdown "$results/summary.md"
code=$?

if [ -f "$results/summary.md" ] && [ -n "${GITHUB_STEP_SUMMARY:-}" ]; then
  cat "$results/summary.md" >> "$GITHUB_STEP_SUMMARY"
fi
if [ -f "$results/results.json" ] && [ -n "${GITHUB_OUTPUT:-}" ]; then
  node -e '
    const r = JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8"));
    console.log(`passed=${r.passed}\nfailed=${r.failed}\nsuite-version=${r.suite.version}`);
  ' "$results/results.json" >> "$GITHUB_OUTPUT"
fi
exit "$code"
