#!/usr/bin/env bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get -qq update
apt-get -qq install -y docker.io docker-compose-v2
if ! docker info >/dev/null 2>&1; then
  nohup dockerd --host=unix:///var/run/docker.sock >/tmp/uibase-docker.log 2>&1 </dev/null &
  for _ in {1..60}; do docker info >/dev/null 2>&1 && break; sleep 2; done
fi
docker info --format '{{.ServerVersion}}'
export THI360_DB_PORT=127.0.0.1:54360 THI360_REDIS_PORT=127.0.0.1:63790 THI360_KC_PORT=127.0.0.1:8360
export THI360_S3_PORT=127.0.0.1:9360 THI360_S3_CONSOLE_PORT=127.0.0.1:9361
export THI360_SMTP_PORT=127.0.0.1:1360 THI360_MAIL_UI_PORT=127.0.0.1:8361
export COMPOSE_PROJECT_NAME=uibase_at
docker compose -f infra/docker-compose.yml up -d
init="$(docker compose -f infra/docker-compose.yml ps -a -q keycloak-init)"
test -n "$init"
test "$(docker wait "$init")" = 0
bash e2e/ci-at/lifetime.sh ready
