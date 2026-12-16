"""The landmark bake with gltfpack taken from another checkout's node_modules (this worktree's shared one lacks it)."""
import os, sys
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'blender', 'landmarks'))
sys.path[:0] = [R, os.path.dirname(R), os.path.join(os.path.dirname(R), 'roadside')]
import export_game
export_game.GLTFPACK[1] = os.environ['GLTFPACK']   # .../node_modules/gltfpack/cli.js of a checkout that has it
import landmarks
landmarks.main()
