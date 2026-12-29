# Building a milestone

For `workon:start`, when the notebook has a `roadmap.md`. A milestone is an ordinary task whose brief comes from the design. It gets its own notebook inside the feature's (`m1/`, `m2/`), and its own branch, `<feature>-m1`.

## Choosing

Bring the roadmap up to date first: a milestone that was built may have been merged since. Then take the one the user asked for, the one in progress, or the first whose needs are met. If its needs are built but not merged, ask whether to build on that branch or wait. If nothing is left, say so, and go through the done-when list of the whole feature with the user.

If the design was never settled, return to `workon:research`.

## Framing it

Write `m<N>/brief.md` from the milestone's entry in `design.md`: its goal, its done-when items, and a link to the design. The choices in the design are settled, so don't reopen them. Reuse the feature's `terrain.md`.

**Has the ground moved?** Compare the design's commit with the start commit, for the paths under "Relies on" in the design: `git diff --stat <design commit>..<start commit> -- <paths>`. Changes from earlier milestones are expected. If others matter here, have the architect check that the design still holds (`Job: design`, with the list of changes), and tell the user what it says.

Then carry on from "Map" in the start skill. Skip the mapper, unless the ground has moved. Give the architect and the critic the extra line `Design: <design.md>`.

## If the design turns out wrong

Better to find out now than three milestones later. Stop and show the user what the code revealed. If they agree, have the architect correct `design.md`, note why in the feature's `progress.md`, and mark the milestones it affects as "look again". Never build something different from the design without saying so.

## Finishing

Update the milestone's state in `roadmap.md`, and name the next one in the handover.
