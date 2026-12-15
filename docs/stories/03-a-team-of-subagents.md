# A team of subagents

## What the owner said

The round began on the evening of 5 December with one message that set the goal and the split of the work:

> "the goal is too make it perform better and get better metrics and more graphic effort and more detailed asset
>
> I allow you to download blender to use blender for rendering (if you are using blender, always use opus for initial
> modeling and Fable subagents for detailing, remember this in our claude.md in our system"

## How the work was split

**One orchestrator.** A single session (Claude Fable 5.2) planned the tracks, wrote every brief, reviewed pictures and
diffs, merged, recorded the metrics and talked to the owner. It wrote almost no feature code itself.

**One track, one worktree.** Every piece of work got its own git worktree and branch, so many agents could edit the
same repository without touching each other's files. Only the orchestrator merged; agents never pushed.

**A brief like a note to a peer.** The goal in a paragraph; where (worktree, branch, scratch folder, the files that
matter); what the orchestrator already knew and had ruled out; what to do, in order; the limits (frame budget, no
edits to what the work is measured by, no real brand names); what "done" means. The brief for the flashing-road fix
gave the map coordinates of the fault, asked for a detector before any fix and ended with "all 40 Atlanta routes clean
on your final commit". Every agent also read one shared house-rules file.

**Models by kind of work.** Opus agents wrote code, measured, built the cities and made the first model of every
Blender asset. Fable agents only detailed Blender assets, starting from the Opus model, as the owner's rule says.
Cheaper models were meant for mechanical work; in practice one Sonnet agent built the city picker and nothing else was
judged mechanical enough.

**Review from pictures.** Nothing was called done from a report alone. The orchestrator looked at the rendered
pictures and ran the checks itself. It sent back the first pickup (it read as a 1980s truck), the first buildings pass
(no visible difference), a trial of real ground heights for Atlanta (grass through the freeway lanes) and the lowered
freeway twice. Review also caught what agents' own checks missed: one agent reported its routes clean after driving 11
of 40, and the other 29 found five street junctions blocked by its new barrier (attempt 33).

## The numbers

Counted from the agents' own transcripts on the afternoon of 7 December, including the two agents writing these
documents: 71 agents (56 Opus, 14 Fable, 1 Sonnet), about 17,600 tool calls and about 12.6 million output tokens. The
largest single job was the lowered freeway: one Opus agent made 1,387 tool calls over about nine hours of active time
before it ran out of working context, and a fresh agent took over in the same worktree.

Up to ten agents ran at once, on one Mac mini with one GPU. Every Blender render and browser measurement queued for
it, sometimes for ten to twenty minutes a turn, so more agents did not mean faster work: see [One GPU, many
agents](04-one-gpu-many-agents.md).

## What went wrong

- Two agents fixed the same bug an hour apart, because the orchestrator mentioned the same hitch to both. One owner
  per problem since.
- The orchestrator merged the commit an agent named second, which was the older one, and missed the feature the merge
  message claimed. Merge by branch tip, or check `git log` first.

## What is left behind

- [docs/BUILD_STORY.md](../BUILD_STORY.md): the team table, every track and branch, the house rules.
- The agent-usage counter and the queue scripts: see [docs/CHECKS.md](../CHECKS.md).
