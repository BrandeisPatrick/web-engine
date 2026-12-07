#!/bin/bash
# quiet.sh <command...>: run a measurement while no Blender run and no test suite loads the machine. Use it INSIDE a
# gpu-run.sh job, around every bench measurement that is recorded (npm run perf --update, metric/metric.py record).
# It takes the quiet lock (cpu-run.sh holds new heavy jobs back while the lock's owner is alive), waits up to
# QUIET_MAX seconds (default 600) for Blender and test-suite processes already running to end, runs the command and
# releases the lock. Two Blender builds outside the queue once slowed a recorded bench by 1 ms; the record was thrown
# away and taken again.
D=${TEAM_DIR:-${TMPDIR:-/tmp}/web-engine-team}; mkdir -p "$D"; L=$D/quiet.lock
busy() { pgrep -f "MacOS/Blender|blender -b|blender --background|test/run\.mjs|test/all\.mjs" > /dev/null; }
echo $$ > "$L"; trap 'rm -f "$L"' EXIT
t0=$SECONDS
while busy; do
  [ $((SECONDS - t0)) -ge "${QUIET_MAX:-600}" ] && { echo "quiet.sh: still busy after ${QUIET_MAX:-600} s, measuring anyway"; break; }
  sleep 5
done
echo "quiet.sh: waited $((SECONDS - t0)) s, measuring at $(date +%H:%M:%S)"
"$@"
