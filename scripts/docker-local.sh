#!/usr/bin/env bash
set -euo pipefail

project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
env_file="$project_dir/.env.docker.local"
cd "$project_dir"

if ! docker info >/dev/null 2>&1; then
  echo 'Docker 服务未运行；请先启动 Docker Desktop。' >&2
  exit 1
fi

if [[ ! -f "$env_file" ]]; then
  umask 077
  printf 'POSTGRES_PASSWORD=%s\nHOST_PORT=4320\n' "$(openssl rand -hex 24)" > "$env_file"
  echo '已生成仅保存在本机的 Docker 数据库凭证。'
fi

action="${1:-up}"
case "$action" in
  up)
    docker compose --env-file "$env_file" config --quiet
    docker compose --env-file "$env_file" up -d --build --wait
    host_port="$(sed -n 's/^HOST_PORT=//p' "$env_file")"
    echo "网页地址: http://127.0.0.1:${HOST_PORT:-${host_port:-4320}}/"
    echo 'PostgreSQL 数据库端口不能在浏览器中打开。'
    ;;
  status) docker compose --env-file "$env_file" ps ;;
  logs) docker compose --env-file "$env_file" logs --tail=100 "${2:-web}" ;;
  restart) docker compose --env-file "$env_file" restart web ;;
  down) docker compose --env-file "$env_file" down ;;
  *) echo '用法: ./scripts/docker-local.sh [up|status|logs|restart|down]' >&2; exit 2 ;;
esac
