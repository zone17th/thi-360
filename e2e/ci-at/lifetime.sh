#!/usr/bin/env bash
set -euo pipefail
case "$1" in ready|before|after) phase=$1 ;; *) exit 2 ;; esac
baseline=e2e/ci-at/.service-generation
# Pair the VM boot with init's start tick: a distro can restart while another keeps its VM alive.
boot=$(cat /proc/sys/kernel/random/boot_id)
init_tick=$(awk '{print $22}' /proc/1/stat)
[[ $boot =~ ^[0-9a-f-]{36}$ && $init_tick =~ ^[0-9]+$ ]] || { echo "$phase distro-generation=unavailable"; exit 1; }
distro="$boot:$init_tick"
d=recorded
if [[ $phase != ready ]]; then
  read -r original_distro original_postgres < "$baseline" || { echo "$phase service-baseline=unavailable"; exit 1; }
  d=changed
  [[ $original_distro != "$distro" ]] || d=unchanged
fi
if ! state=$(docker inspect --format '{{.Id}} {{.State.StartedAt}} {{.RestartCount}} {{.State.Health.Status}}' uibase_at-postgres-1 2>/dev/null); then
  echo "$phase Ubuntu-24.04=running distro-generation=$d postgres=unavailable"
  exit 1
fi
read -r id started restarts health extra <<<"$state"
[[ $id =~ ^[a-f0-9]{64}$ && $started =~ ^[0-9T:Z.+-]+$ && $restarts =~ ^[0-9]+$ && -z $extra ]] || { echo "$phase postgres-state=invalid"; exit 1; }
case "$health" in healthy|starting|unhealthy) ;; *) health=unknown ;; esac
postgres="$id:$started:$restarts"
if [[ $phase == ready ]]; then
  printf '%s %s\n' "$distro" "$postgres" > "$baseline"
  echo "ready Ubuntu-24.04=running postgres=$health generation=recorded"
else
  p=changed
  [[ $original_postgres != "$postgres" ]] || p=unchanged
  echo "$phase Ubuntu-24.04=running distro-generation=$d postgres-generation=$p postgres=$health"
  [[ $d == unchanged && $p == unchanged ]] || exit 1
fi
[[ $health == healthy ]]
