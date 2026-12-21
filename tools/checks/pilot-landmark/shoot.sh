#!/bin/bash
# shoot.sh <out-dir>: the landmark's fixed views (cameras, and the cars start, cross and avenue-foot) at the city's
# hour, noon, night, and on the phone tier; two tickets of the picture lane, each a few page loads one after another
HERE=$(cd "$(dirname "$0")" && pwd); OUT=${OUT:-/tmp/pilot-landmark}; mkdir -p "$OUT"
cd "$(git -C "$HERE" rev-parse --show-toplevel)" || exit 1
O=$1; mkdir -p "$O"
J=tools/checks/data/atlanta-pilot-landmark-shots.json
C=$HERE/cars.json
one() { # a page that failed to load (another worktree re-optimising the shared dependencies) is tried again
  for n in 1 2 3; do node "$@" > "$O/log-$(basename "$4").txt" 2>&1 && return; sleep 5; done
  echo "FAILED: $*" >> "$O/log.txt"
}
export -f one; export O J C
GPU_LIMIT=900 tools/team/gpu-share.sh bash -c '
  one tools/checks/shots.mjs atlanta-drive $J "$O/cam" --query="&pilot"
  one tools/checks/shots.mjs atlanta-drive $J "$O/noon" --query="&pilot&t=noon"
  one tools/checks/shots.mjs atlanta-drive $J "$O/night" --query="&pilot&t=night"
  one tools/checks/shots.mjs atlanta-drive $J "$O/phone" --query="&pilot" --quality=mobile
  one tools/checks/shots.mjs atlanta-drive $J "$O/phone-night" --query="&pilot&t=night" --quality=mobile'
echo "cams $?" >> "$O/log.txt"
GPU_LIMIT=900 tools/team/gpu-share.sh bash -c '
  one tools/checks/street-shots.mjs atlanta-drive $C "$O/car" --query="&pilot"
  one tools/checks/street-shots.mjs atlanta-drive $C "$O/car-night" --query="&pilot&t=night"
  one tools/checks/street-shots.mjs atlanta-drive $C "$O/car-phone" --query="&pilot" --quality=mobile'
echo "cars $?" >> "$O/log.txt"
echo done >> "$O/log.txt"
