#!/bin/bash
# ab-foot.sh [rounds]: frame cost at the tower's foot, at its entrance and at the bench view `downtown`, the old tower
# against the new, alternating page loads, both tiers at their bench sizes (one job of the main queue, under quiet.sh)
HERE=$(cd "$(dirname "$0")" && pwd); OUT=${OUT:-/tmp/pilot-landmark}; mkdir -p "$OUT"
cd "$(git -C "$HERE" rev-parse --show-toplevel)" || exit 1
BASE=6b9c73da; TIP=$(git rev-parse pilot/landmark)
[ -n "$(git status --porcelain --untracked-files=no)" ] && { echo "worktree not clean"; exit 1; }
trap 'git checkout -q pilot/landmark' EXIT
mkdir -p $OUT/ab
for k in $(seq 1 ${1:-3}); do for side in base tip; do
  git checkout -q --detach $([ $side = base ] && echo $BASE || echo $TIP)
  for tier in desktop:2268x1473 mobile:1280x720; do
    for n in 1 2 3; do
      node tools/checks/shots.mjs atlanta-drive $HERE/ms-views.json $OUT/ab/$side$k-${tier%%:*} --query="&pilot" --quality=${tier%%:*} --size=${tier##*:} --ms=7 > $OUT/ab/log.txt 2>&1 && break; sleep 3
    done
    grep "^ms\|^shot" $OUT/ab/log.txt | grep -v warm | sed "s/^/$side$k ${tier%%:*} /"
  done
done; done
