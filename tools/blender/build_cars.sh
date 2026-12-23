#!/bin/bash
# build_cars.sh [build|export|views|all] [type ...]: every model car from nothing, one Blender at a time.
#   build   the car's script -> tools/blender/out/<dir>/<name>.blend (no previews)
#   export  export_game.py   -> samples/public/vehicles/<type>/{hero,mid,far}.glb
#   (the saloon, coupe, crossover and pickup also have the level for the car the player drives: built with --player
#   into out/<dir>-player, exported as player.glb)
#   views   level_views.py   -> $VIEWS_OUT/<type>-<view>-<level>.png (default tools/blender/out/levels)
#   all     build, then export (the default)
# Types: saloon coupe crossover pickup-crew step-van van-cargo-high van-cargo-low van-shuttle (default: all eight).
# RUN=<wrapper> runs each Blender through a wrapper (a shared machine's queue); EXTRA="..." is passed to level_views.py.
set -e
cd "$(dirname "$0")/../.."
step=${1:-all}; [ $# -gt 0 ] && shift
types=${*:-saloon coupe crossover pickup-crew step-van van-cargo-high van-cargo-low van-shuttle}
B="$RUN blender -b"
for t in $types; do
  player=
  case $t in
    saloon)       script=saloon;  dir=saloon;  name=saloon;  args=; player=1 ;;
    coupe)        script=coupe;   dir=coupe;   name=coupe;   args=; player=1 ;;
    crossover)    script=suv;     dir=suv;     name=suv;     args=; player=1 ;;
    pickup-crew)  script=pickup;  dir=pickup;  name=pickup;  args=; player=1 ;;
    step-van)     script=stepvan; dir=stepvan; name=stepvan; args= ;;
    van-*)        script=van;     dir=$t;      name=$t;      args="--variant ${t#van-}" ;;
    *) echo "unknown type $t"; exit 1 ;;
  esac
  blend=tools/blender/out/$dir/$name.blend
  if [ "$step" = build ] || [ "$step" = all ]; then
    $B --factory-startup -P tools/blender/cars/$script.py -- $args --out tools/blender/out/$dir --no-render | grep -E "^(dims|triangles|contract)|Error|Traceback" || true
    if [ -n "$player" ]; then
      $B --factory-startup -P tools/blender/cars/$script.py -- $args --player --out tools/blender/out/$dir-player --no-render | grep -E "^(triangles|contract)|Error|Traceback" || true
    fi
  fi
  if [ "$step" = export ] || [ "$step" = all ]; then
    $B "$blend" -P tools/blender/export_game.py -- --car "$t" | grep -E "^$t|Error|Traceback|assert" || true
    if [ -n "$player" ]; then
      $B "tools/blender/out/$dir-player/$name.blend" -P tools/blender/export_game.py -- --car "$t" --player | grep -E "^$t|Error|Traceback|assert" || true
    fi
  fi
  if [ "$step" = views ]; then
    $B "$blend" -P tools/blender/level_views.py -- --car "$t" --out "${VIEWS_OUT:-tools/blender/out/levels}" $EXTRA | grep -E "^level_views|Error|Traceback" || true
  fi
done
