#!/bin/bash
# accept.sh <attempt> <model> <subject> <notes-dir>: the merger's run after a merge, with a clean tree: accept the bench
# pictures (npm run perf --update --accept), record the metric attempt (metric/metric.py record), build, load the city
# pages. Only the person who merges runs it (budgets, baselines and goldens are theirs). It reads three plain-text
# files from <notes-dir>: accept-<attempt>.why (the accept reason for bench/LOG.md), .what and .note (the metric row).
# Every GPU step goes through gpu-run.sh at priority 1 with its own time limit; inside the lock each measurement
# waits until the owner is not using the GPU (wait-idle.sh: if he is, the lock is given back and the check repeats
# 90 s later, for about an hour) and no Blender or test run loads the machine (quiet.sh). npm run perf's exit code 2
# (noise), or an update it refused for noise, is retried up to three times. Logs go to $TEAM_DIR/accept-<attempt>/. With PLAY_SITE=<folder> the build
# is copied there afterwards (a local copy to play).
set -uo pipefail
N=$1; MODEL=$2; SUBJ=$3; NOTES=$4
# (the queue scripts have a T and a D of their own: an exported one would be theirs inside the lock)
TOOLS=$(cd "$(dirname "$0")" && pwd); G="$TOOLS/gpu-run.sh"; export GPU_PRIO=1 TOOLS
LOGS=${TEAM_DIR:-${TMPDIR:-/tmp}/web-engine-team}/accept-$N; mkdir -p "$LOGS"; export LOGS
cd "$(git -C "$TOOLS" rev-parse --show-toplevel)" || exit 1
for f in why what note; do test -s "$NOTES/accept-$N.$f" || { echo "write $NOTES/accept-$N.$f first"; exit 1; }; done
test -z "$(git status --porcelain)" || { echo "tree not clean"; git status --short | head; exit 1; }
export WHY="$(cat "$NOTES/accept-$N.why")" WHAT="$(cat "$NOTES/accept-$N.what")" NOTE="$(cat "$NOTES/accept-$N.note")" MODEL
quiet='QUIET_IDLE=1 "$TOOLS/quiet.sh" '
held() { # held <command string> <log>: the command's exit code, 97 when the GPU never got quiet
  local t c
  for t in $(seq 1 40); do
    "$G" sh -c "$quiet$1" > "$2" 2>&1; c=$?
    [ "$c" != 97 ] && return $c
    echo "the owner is using the GPU (try $t); waiting 90 s outside the queue"; sleep 90
  done
  return 97
}
for i in 1 2 3; do
  held 'timeout 1300 npm run perf -- --update --accept="$WHY"' "$LOGS/perf.log"; code=$?
  echo "perf accept run $i exit $code"
  [ "$code" != 2 ] && ! grep -q "refused: the run is noisy" "$LOGS/perf.log" && break # (noise next to a real problem exits 1)
done
[ "$code" = 97 ] && { echo "not measured: the GPU never got quiet"; exit 1; }
[ "$code" -ge 126 ] && { echo "not measured: the run did not start"; tail -n 3 "$LOGS/perf.log"; exit 1; }
grep -E "over budget|ceiling|FAIL" "$LOGS/perf.log" | head -8
git add bench
git diff --cached --quiet || git commit -q -m "bench: accept the pictures, $SUBJ"
export GPU_LIMIT=2400
held 'python3 metric/metric.py record --model "$MODEL" --what "$WHAT" --note "$NOTE"' "$LOGS/attempt.log"; code=$?
unset GPU_LIMIT
echo "metric exit $code"
[ "$code" = 97 ] && { echo "metric not recorded: the GPU never got quiet"; exit 1; }
git add metric && git commit -q -m "metric: attempt $N, $SUBJ"
tail -n 12 "$LOGS/attempt.log"
"$G" timeout 1200 sh -c 'npm run build > "$LOGS/build.log" 2>&1; echo "build exit $?"; for p in atlanta-drive chicago-drive miami-drive; do timeout 240 node test/browser/check-page.mjs $p > "$LOGS/check-$p.log" 2>&1; echo "check-page $p exit $?"; done; timeout 300 node test/browser/nyc-drive.mjs > "$LOGS/check-nyc.log" 2>&1; echo "nyc-drive exit $?"'
if [ -n "${PLAY_SITE:-}" ] && [ -d dist ]; then rsync -a --delete dist/ "$PLAY_SITE/" && echo "play copy updated from $(git rev-parse --short HEAD)"; fi
git log --oneline -n 4 | cut -c1-110
echo finished
