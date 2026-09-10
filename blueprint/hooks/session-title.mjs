#!/usr/bin/env node
// UserPromptSubmit hook: when the prompt runs /blueprint:unfold, /blueprint:preview or
// /blueprint:reconstruct, set the session title to "Blueprint: <summary of the request>"
// (or "Blueprint preview: <summary> vs <change>", or "Blueprint reconstruct: <summary>"). The skill refines the
// title later where the agent has a tool that renames the session.
// For any other prompt it prints nothing, so it changes nothing.

import { titleFor } from "./title.mjs";

let raw = "";
for await (const chunk of process.stdin) raw += chunk;

let input = {};
try {
  input = JSON.parse(raw);
} catch {
  process.exit(0);
}

const title = titleFor(input.prompt);
if (title) {
  process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "UserPromptSubmit", sessionTitle: title } }));
}
