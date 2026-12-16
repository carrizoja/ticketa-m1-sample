#!/usr/bin/env bash
# Normalizes the milestone input (m3, M3 or 3 → m3) and prepares the
# results folder; writes step outputs for the rest of the action.
set -euo pipefail

raw="${INPUT_MILESTONE:-}"
n="$(printf '%s' "$raw" | tr '[:upper:]' '[:lower:]' | sed -E 's/^[[:space:]]*m?//; s/[[:space:]]*$//')"
if ! [[ "$n" =~ ^[1-9][0-9]*$ ]]; then
  echo "::error::milestone must look like m3 or 3, got \"$raw\""
  exit 2
fi

dir="${RUNNER_TEMP:-/tmp}/ticketa-checkpoints-m$n"
mkdir -p "$dir"
{
  echo "milestone=m$n"
  echo "artifact-name=ticketa-checkpoints-m$n"
  echo "results-dir=$dir"
} >> "${GITHUB_OUTPUT:?GITHUB_OUTPUT is not set}"
