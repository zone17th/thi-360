#!/usr/bin/env bash
set -eu
printf 'UIBASE_WSL_READY\n'
# EOF releases this foreground session on normal completion or runner termination.
exec timeout 45m cat >/dev/null
