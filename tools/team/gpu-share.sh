#!/bin/bash
# gpu-share.sh <command...>: a second lane beside the GPU queue (gpu-run.sh) for jobs that need a GPU but not a quiet
# one: pictures, scripted drives, page checks, the checker's browser runs. Two run at a time, first come first served.
# NEVER for anything that measures time (npm run perf, an A/B, played-frame, metric record): those stay in gpu-run.sh
# with quiet.sh, and while one of them holds the quiet lock no job starts here; quiet.sh in turn waits for the jobs
# already running here to end. A job that runs longer than GPU_LIMIT seconds (default 600) is stopped with its
# process tree; exit code 124 means the limit was hit. Slots and tickets are plain files and empty directories,
# released with rm -f on the one file and rmdir, never recursively.
D=${TEAM_DIR:-${TMPDIR:-/tmp}/web-engine-team}; QL=$D/quiet.lock; D=$D/gpu.share; Q=$D/q; LIMIT=${GPU_LIMIT:-600}; N=${GPU_SHARE_SLOTS:-2}
mkdir -p "$Q"
T="$Q/$(date +%s)$(printf '%05d' $RANDOM)-$$"
: > "$T"
slot=
free() { [ -n "$slot" ] && { rm -f "$D/slot$slot/pid"; rmdir "$D/slot$slot" 2>/dev/null; slot=; }; }
trap 'rm -f "$T"; free' EXIT
measuring() { [ -f "$QL" ] && kill -0 "$(cat "$QL" 2>/dev/null)" 2>/dev/null; }
while :; do
  for f in "$Q"/*; do [ -e "$f" ] || continue; p=${f##*-}; kill -0 "$p" 2>/dev/null || rm -f "$f"; done
  for i in $(seq 1 "$N"); do  # a slot whose owner is gone is given back
    p=$(cat "$D/slot$i/pid" 2>/dev/null)
    if [ -d "$D/slot$i" ] && { [ -z "$p" ] || ! kill -0 "$p" 2>/dev/null; }; then sleep 1; p2=$(cat "$D/slot$i/pid" 2>/dev/null); [ "$p" = "$p2" ] && { rm -f "$D/slot$i/pid"; rmdir "$D/slot$i" 2>/dev/null; }; fi
  done
  if ! measuring && ls "$Q" | sort | head -n "$N" | grep -qx "${T##*/}"; then
    for i in $(seq 1 "$N"); do
      if mkdir "$D/slot$i" 2>/dev/null; then echo $$ > "$D/slot$i/pid"; slot=$i; break; fi
    done
    if [ -n "$slot" ]; then
      measuring && { free; sleep 3; continue; }   # a measurement took the quiet lock meanwhile: it goes first
      break
    fi
  fi
  sleep 2
done
rm -f "$T"
tree() { for c in $(pgrep -P "$1"); do tree "$c"; echo "$c"; done; }
stop() { kids=$(tree "$child"); kill -TERM "$child" 2>/dev/null; sleep 5; for p in $kids $child; do kill -KILL "$p" 2>/dev/null; done; }
SECONDS=0
"$@" & child=$!
trap 'stop; rm -f "$T"; free; exit 143' TERM INT HUP
while kill -0 "$child" 2>/dev/null; do
  if [ "$SECONDS" -ge "$LIMIT" ]; then
    echo "gpu-share: the job passed its $LIMIT s limit and was stopped: $*" >&2
    stop; wait "$child" 2>/dev/null; exit 124
  fi
  sleep 0.25
done
wait "$child"
