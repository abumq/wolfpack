#!/usr/bin/env node
// Stop hook: when the turn that just ended belongs to an unfold, research or
// preview run that built its page, writes what the run used: tokens by model,
// sub-agents, and an estimated cost at API list prices. An unfold or research
// run writes it into
// generated.runs of the blueprint (for a guide split into modules, the whole run
// on the overview and each module's share on its own blueprint); a preview run
// writes it into runs of the comparison's change.json. An unfold or research run's
// pages are then built again, so their Sources tab names the run's models.
// Prints nothing, so it
// never blocks the turn; any error leaves the files as they are.
//
// Set BLUEPRINT_NO_USAGE=1 to turn it off.

import { countRun, rebuildPages, recordCounted } from "../skills/unfold/scripts/lib/usage.mjs";

let raw = "";
for await (const chunk of process.stdin) raw += chunk;

try {
  if (process.env.BLUEPRINT_NO_USAGE === "1") process.exit(0);
  const input = JSON.parse(raw);
  if (!input || typeof input.transcript_path !== "string") process.exit(0);
  const counted = countRun(input.transcript_path, { sessionId: input.session_id });
  if (counted && recordCounted(counted).length) rebuildPages(counted);
} catch {
  /* never fail the turn over a usage record */
}
