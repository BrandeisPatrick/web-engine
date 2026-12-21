#!/bin/bash
# cpu-run.sh <command...>: start a heavy job that is not in the GPU queue (every Blender run, every npm test) only
# while nobody is measuring: it waits while quiet.sh's lock exists and its owner is alive, then runs the command. It
# does not queue: several may run at once.
D=${TEAM_DIR:-${TMPDIR:-/tmp}/web-engine-team}; L=$D/quiet.lock
while [ -f "$L" ] && kill -0 "$(cat "$L" 2>/dev/null)" 2>/dev/null; do sleep 5; done
exec "$@"
