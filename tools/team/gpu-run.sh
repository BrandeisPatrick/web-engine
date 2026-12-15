#!/bin/bash
# gpu-run.sh <command...>: one GPU job at a time on the whole machine, first come first served: the main queue, for
# jobs that measure time (npm run perf, an A/B, played-frame), each wrapped in quiet.sh; pictures and drives go to gpu-share.sh (docs/CHECKS.md, "Working as
# a team on one machine").
# A job that runs longer than GPU_LIMIT seconds (default 1500, 25 min) is stopped with its whole process tree, so a
# hung browser run cannot hold the queue (one did for an hour). Exit code 124 means the limit was hit. If this script
# is itself stopped, its job is stopped with it, so the lock is never free while the job still draws.
# The queue is a folder of tickets named <priority><time><random>-<pid>; the lowest name runs. GPU_PRIO=<0-9>
# (default 2) jumps the queue: keep it for the one accept run of the person merging. A rule that put one kind of job
# first once starved every other agent's jobs for 50 minutes, and a rule that made every waiter think it was ahead
# deadlocked the queue for ten: test a change to this script live, on its own folder, before others use it.
# The lock is a directory holding only the file pid; it is released by removing that file and then the empty
# directory (rmdir), never recursively.
#   TEAM_DIR   the shared state folder (default: web-engine-team under the system temp folder); every agent on the
#              machine must use the same one
D=${TEAM_DIR:-${TMPDIR:-/tmp}/web-engine-team}
LOCK=$D/gpu.lock; Q=$D/gpu.queue; LIMIT=${GPU_LIMIT:-1500}
mkdir -p "$Q"
T="$Q/${GPU_PRIO:-2}$(date +%s)$(printf '%05d' $RANDOM)-$$"
: > "$T"
trap 'rm -f "$T"' EXIT
release() { rm -f "$LOCK/pid"; rmdir "$LOCK" 2>/dev/null; }
while :; do
  for f in "$Q"/*; do [ -e "$f" ] || continue; p=${f##*-}; kill -0 "$p" 2>/dev/null || rm -f "$f"; done # tickets of dead waiters
  first=$(ls "$Q" | sort | head -1)
  if [ "$Q/$first" = "$T" ]; then
    if mkdir "$LOCK" 2>/dev/null; then break; fi
    pid=$(cat "$LOCK/pid" 2>/dev/null)
    if [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; then release; continue; fi # the holder died
  fi
  sleep 1
done
echo $$ > "$LOCK/pid"
rm -f "$T"
trap release EXIT
# The picture lane's turn (gpu-share.sh): no job starts there while a measurement runs, so a line of them back to back
# once kept it shut for an hour. Its jobs that have waited LANE_AGE seconds (600) start first, for at most 10 minutes.
starved() {
  for f in "$D"/gpu.share/q/*; do
    [ -e "$f" ] || continue; n=${f##*/}
    [ $(($(date +%s) - ${n:0:10})) -ge "${LANE_AGE:-600}" ] && kill -0 "${n##*-}" 2>/dev/null && return 0
  done
  return 1
}
SECONDS=0; while [ "$SECONDS" -lt 600 ] && starved; do sleep 2; done
tree() { for c in $(pgrep -P "$1"); do tree "$c"; echo "$c"; done; }
stop() { kids=$(tree "$child"); kill -TERM "$child" 2>/dev/null; sleep 5; for p in $kids $child; do kill -KILL "$p" 2>/dev/null; done; }
SECONDS=0 # the limit counts the job's own time, not the wait in the queue
"$@" & child=$!
trap 'stop; exit 143' TERM INT HUP
while kill -0 "$child" 2>/dev/null; do
  if [ "$SECONDS" -ge "$LIMIT" ]; then
    echo "gpu-run: the job passed its $LIMIT s limit and was stopped: $*" >&2
    stop; wait "$child" 2>/dev/null; exit 124
  fi
  sleep 0.25
done
wait "$child"
