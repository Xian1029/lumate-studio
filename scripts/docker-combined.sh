#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
if [[ "${1:-up}" == up ]]; then
  node scripts/prepare-combined.mjs
  # Keep the optional host-only animation worker available before the Docker
  # app starts; the container cannot reliably reach model APIs directly.
  if [[ -f .local/skills/worker.json ]]; then node scripts/start-skills-worker.mjs; fi
fi
if [[ ! -f .local/combined/compose.env ]]; then
  echo '请先按 docs/DOCKER_COMBINED.md 准备现有数据卷和本地配置。' >&2
  exit 1
fi
compose=(docker compose --env-file .local/combined/compose.env -f compose.yaml -f compose.integrated.yaml)
case "${1:-up}" in
  up) "${compose[@]}" up -d --build --wait; node deploy/register-combined.mjs; "${compose[@]}" stop mock_lumate ;;
  demo) node deploy/register-combined.mjs --demo ;;
  status) "${compose[@]}" ps ;;
  logs) "${compose[@]}" logs --tail=80 "${2:-combined_gateway}" ;;
  stop) "${compose[@]}" stop lumate_api lumate_web combined_gateway ;;
  *) echo '用法: docker-combined.sh [up|demo|status|logs|stop]' >&2; exit 2 ;;
esac
