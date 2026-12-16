#!/usr/bin/env bash
# Starts docker compose (when asked or when a compose file exists), runs the
# setup command, starts the API in the background (log in the results
# folder) and waits until the health path answers.
set -euo pipefail

cd "${INPUT_WORKING_DIRECTORY:-.}"
results="${RESULTS_DIR:?RESULTS_DIR is not set}"
mkdir -p "$results"

has_compose_file() {
  for f in compose.yaml compose.yml docker-compose.yaml docker-compose.yml; do
    [ -f "$f" ] && return 0
  done
  return 1
}

compose="${INPUT_COMPOSE:-auto}"
if [ "$compose" = "true" ] || { [ "$compose" = "auto" ] && has_compose_file; }; then
  echo "::group::docker compose up -d --wait"
  docker compose up -d --wait
  echo "::endgroup::"
fi

if [ -n "${INPUT_SETUP_COMMAND:-}" ]; then
  echo "::group::Setup: $INPUT_SETUP_COMMAND"
  bash -euo pipefail -c "$INPUT_SETUP_COMMAND"
  echo "::endgroup::"
fi

pid=""
if [ -n "${INPUT_START_COMMAND:-}" ]; then
  echo "Starting the API: $INPUT_START_COMMAND (log: $results/api.log)"
  nohup bash -c "$INPUT_START_COMMAND" > "$results/api.log" 2>&1 &
  pid=$!
  echo "$pid" > "$results/api.pid"
fi

health="${INPUT_HEALTH_PATH-/health}"
[ -z "$health" ] && exit 0
base="${INPUT_BASE_URL:-http://localhost:3000}"
url="${base%/}$health"
timeout="${INPUT_WAIT_TIMEOUT:-120}"
deadline=$((SECONDS + timeout))
echo "Waiting up to ${timeout}s for $url"
until curl -fs -o /dev/null --max-time 5 "$url"; do
  if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then
    echo "::error::The API exited before $url answered. Last lines of its log:"
    tail -n 50 "$results/api.log" || true
    exit 1
  fi
  if [ "$SECONDS" -ge "$deadline" ]; then
    echo "::error::$url did not answer 2xx within ${timeout}s."
    [ -n "$pid" ] && tail -n 50 "$results/api.log" || true
    exit 1
  fi
  sleep 1
done
echo "The API is up."
