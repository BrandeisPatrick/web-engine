#!/bin/bash
# quiet.sh <command...>: run a measurement while no Blender run and no test suite loads the machine. Use it INSIDE a
# gpu-run.sh job, around every bench measurement that is recorded (npm run perf --update, metric/metric.py record).
# It takes the quiet lock (cpu-run.sh holds new heavy jobs back while the lock's owner is alive), waits up to
# QUIET_MAX seconds (default 600) for Blender and test-suite processes already running to end, runs the command and
# releases the lock. Two Blender builds outside the queue once slowed a recorded bench by 1 ms; the record was thrown
# away and taken again.
D=${TEAM_DIR:-${TMPDIR:-/tmp}/web-engine-team}; mkdir -p "$D"; L=$D/quiet.lock
# Jobs in the second GPU lane (gpu-share.sh: pictures, drives, page checks) count as load too: no new one starts while
# this lock is held, and the ones already running are waited for like a Blender run.
# (The programs themselves: a watcher whose command line only named the test runner once cost every timing ten minutes.)
busy() {
  pgrep -f '^[^ ]*([Bb]lender( |$)|node .*test/(run|all)\.mjs)' > /dev/null && return 0
  for f in "$D"/gpu.share/slot*/pid; do [ -e "$f" ] && kill -0 "$(cat "$f" 2>/dev/null)" 2>/dev/null && return 0; done
  return 1
}
echo $$ > "$L"; trap 'rm -f "$L"' EXIT
sleep 4   # a second-lane job that was taking its slot as the lock appeared either shows up now or steps back
t0=$SECONDS
while busy; do
  [ $((SECONDS - t0)) -ge "${QUIET_MAX:-600}" ] && { echo "quiet.sh: still busy after ${QUIET_MAX:-600} s, measuring anyway"; break; }
  sleep 5
done
# QUIET_IDLE=1 (a recorded measurement): also wait until the owner is not using the GPU; exit 97 if he is
if [ -n "${QUIET_IDLE:-}" ]; then "$(dirname "$0")/wait-idle.sh" 2 45 || { echo "quiet.sh: the GPU is in use by something outside the queues"; exit 97; }; fi
echo "quiet.sh: waited $((SECONDS - t0)) s, measuring at $(date +%H:%M:%S)"
"$@"
