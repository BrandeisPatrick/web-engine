#!/bin/bash
# cpu-run.sh <command...>: start a heavy job that is not in the GPU queue (every Blender run, every npm test) only
# while nobody is measuring: it waits while quiet.sh's lock exists and its owner is alive, then runs the command.
# One `npm test` at a time (two at once pushed a 16 GB machine 6 GB into swap); other jobs do not queue. Put a
# timeout after this script, not before it, so the wait does not count: cpu-run.sh timeout 900 npm test
D=${TEAM_DIR:-${TMPDIR:-/tmp}/web-engine-team}; L=$D/quiet.lock; T=$D/test.lock
while [ -f "$L" ] && kill -0 "$(cat "$L" 2>/dev/null)" 2>/dev/null; do sleep 5; done
case "$*" in *"npm test"*)
  mkdir -p "$D"
  until ( set -o noclobber; echo $$ > "$T" ) 2>/dev/null; do # the lock's owner gone: the lock is stale
    p=$(cat "$T" 2>/dev/null); kill -0 "$p" 2>/dev/null || { [ "$(cat "$T" 2>/dev/null)" = "$p" ] && rm -f "$T"; }
    sleep 5
  done
  trap 'rm -f "$T"' EXIT
  "$@"; exit $?;;
esac
exec "$@"
