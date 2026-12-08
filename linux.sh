#!/bin/sh
set -eu
set +x
cd "$(dirname "$0")"

case "${1:-up}" in
  prepare)
    exec python3 deploy/online-env.py prepare ;;
  check)
    exec python3 deploy/online-env.py check ;;
  up)
    python3 deploy/online-env.py check
    docker info >/dev/null
    docker compose version >/dev/null
    docker compose --env-file deploy/.env.production -f docker-compose.deploy.yml up -d --build --wait
    docker compose --env-file deploy/.env.production -f docker-compose.deploy.yml exec -T web node deploy/register-production-client.mjs ;;
  status)
    docker compose --env-file deploy/.env.production -f docker-compose.deploy.yml ps ;;
  logs)
    docker compose --env-file deploy/.env.production -f docker-compose.deploy.yml logs --tail=80 "${2:-web}" ;;
  stop)
    docker compose --env-file deploy/.env.production -f docker-compose.deploy.yml stop ;;
  *)
    echo '用法：sh linux.sh [prepare|check|up|status|logs|stop]' >&2
    exit 2 ;;
esac
