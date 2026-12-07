#!/bin/bash
# wait-idle.sh [quiet samples needed, 9] [max seconds, 10800]: wait until nobody is using the GPU (the owner may be
# playing the local copy, or another game), then exit 0; exit 3 at the time limit. macOS only (ioreg).
# A sample (about every 10 s) is the mean of six readings of the GPU's own "Device Utilization %" over three seconds;
# quiet is under 15 %. Ordinary browsing reads 0 to 10, a WebGL game far higher. Run it inside a gpu-run.sh job, just
# before a measurement that is recorded (accept.sh does), so no other agent's job runs while it waits.
D=${TEAM_DIR:-${TMPDIR:-/tmp}/web-engine-team}; mkdir -p "$D"
need=${1:-9}; max=${2:-10800}; ok=0; t0=$SECONDS
sample() {
  local sum=0 n=0 v
  for i in 1 2 3 4 5 6; do
    v=$(ioreg -r -d 1 -w 0 -c IOAccelerator 2>/dev/null | grep -o '"Device Utilization %"=[0-9]*' | head -n 1 | cut -d= -f2)
    [ -n "$v" ] && { sum=$((sum + v)); n=$((n + 1)); }
    perl -e 'select(undef,undef,undef,0.5)'
  done
  [ "$n" -gt 0 ] && echo $((sum / n)) || echo 99
}
while :; do
  g=$(sample)
  if [ "$g" -lt 15 ]; then ok=$((ok + 1)); else ok=0; fi
  echo "$(date +%H:%M:%S) gpu ${g}% quiet ${ok}/${need}" >> "$D/wait-idle.log"
  [ "$ok" -ge "$need" ] && exit 0
  [ $((SECONDS - t0)) -ge "$max" ] && exit 3
  sleep 7
done
