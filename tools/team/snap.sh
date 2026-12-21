#!/bin/bash
# snap.sh <folder> [commit]: a copy of this worktree's files as of <commit> (default HEAD) in a new <folder>, made with
# APFS clones (no disk for unchanged files), so the before pictures of a commit can be taken (run the copy's own
# tools/checks/street-shots.mjs: every tool finds the repository from its own place) while the worktree goes on
# changing. A picture job that reads the worktree freezes it for as long as the job waits in the queue: one stood for
# an hour behind six agents. The worktree must be clean. The copy has no .git, so nothing in it can touch the
# repository; its node_modules is a link to the worktree's. Remove it with `trash` when the pictures are taken.
R=$(cd "$(dirname "$0")/../.." && pwd)
D=$1; commit=${2:-HEAD}
[ -n "$D" ] || { echo "usage: snap.sh <folder> [commit]"; exit 1; }
cd "$R" || exit 1
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "worktree not clean"; exit 1; }
[ -e "$D" ] && { echo "$D exists"; exit 1; }
mkdir -p "$D"
for f in $(ls -A); do
  case $f in .git|node_modules|dist) continue;; esac
  cp -Rc "$f" "$D/$f"
done
ln -s "$(cd node_modules && pwd -P)" "$D/node_modules"
git diff --name-status --no-renames "$commit" HEAD | while IFS=$'\t' read -r st p; do
  case $st in
    A) rm -f "$D/$p";;                                  # added since: not in the commit
    *) mkdir -p "$(dirname "$D/$p")"; git show "$commit:$p" > "$D/$p";;
  esac
done
git rev-parse --short "$commit" > "$D/SNAPSHOT"
echo "$D at $(cat "$D/SNAPSHOT")"
