import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { titleFor } from "../hooks/title.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const hook = join(root, "hooks", "session-title.mjs");
const run = (input) => execFileSync(process.execPath, [hook], { input, encoding: "utf8" });

test("the title summarises the request", () => {
  assert.equal(titleFor("/blueprint:unfold the order checkout flow"), "Blueprint: Order checkout flow");
  assert.equal(titleFor("/blueprint:unfold how does billing turn usage into invoices?"), "Blueprint: Billing turn usage into invoices");
  assert.equal(titleFor("/blueprint:unfold   explain the search indexing pipeline docs/design/search-indexing.md"), "Blueprint: Search indexing pipeline");
  assert.equal(titleFor("/blueprint:unfold the reporting service https://wiki.example.com/reporting-design --out docs/architecture/reporting"), "Blueprint: Reporting service");
  assert.equal(titleFor("/blueprint:unfold the reporting service docs/design.md --depth full"), "Blueprint: Reporting service");
  assert.equal(titleFor("/blueprint:unfold"), "Blueprint");
});

test("a long request is cut at a whole word", () => {
  const t = titleFor("/blueprint:unfold how notifications get from an event to an email, for new backend engineers who join the team");
  assert.equal(t, "Blueprint: How notifications get from an event to an email, for new…");
});

test("a preview prompt names the subject and the change", () => {
  assert.equal(titleFor("/blueprint:preview the photo upload pipeline --against=https://github.com/o/r/pull/42"), "Blueprint preview: Photo upload pipeline vs PR #42");
  assert.equal(titleFor("/blueprint:preview billing --against feature/batch --base develop"), "Blueprint preview: Billing vs feature/batch");
  assert.equal(titleFor("/blueprint:preview billing --against=0123456789abcdef"), "Blueprint preview: Billing vs 0123456");
  assert.equal(titleFor("/blueprint:preview --against=#7"), "Blueprint preview: PR #7");
  const long = titleFor("/blueprint:preview how notifications get from an event to an email for new engineers --against=#77");
  assert.ok(long.length <= 60 && long.endsWith("… vs PR #77"), long);
});

test("a research prompt gets its own prefix", () => {
  assert.equal(titleFor("/blueprint:research Slack message delivery design"), "Blueprint research: Slack message delivery design");
  assert.equal(titleFor("/blueprint:research how does Figma multiplayer work? --out docs/research"), "Blueprint research: Figma multiplayer work");
  assert.equal(titleFor("/blueprint:research"), "Blueprint research");
  assert.equal(titleFor("/blueprint:researcher x"), null);
});

test("other prompts get no title", () => {
  assert.equal(titleFor("explain how billing works"), null);
  assert.equal(titleFor("/blueprint:unfolder billing"), null);
  assert.equal(titleFor("/blueprint:previewx billing"), null);
  assert.equal(titleFor("/review the PR"), null);
});

test("the hook prints the UserPromptSubmit output only for /blueprint:unfold", () => {
  const out = JSON.parse(run(JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "/blueprint:unfold the order checkout flow" })));
  assert.deepEqual(out, { hookSpecificOutput: { hookEventName: "UserPromptSubmit", sessionTitle: "Blueprint: Order checkout flow" } });
  assert.equal(run(JSON.stringify({ hook_event_name: "UserPromptSubmit", prompt: "fix the login bug" })), "");
  assert.equal(run("not json"), "");
});

test("hooks.json runs the hook on UserPromptSubmit from the plugin root", () => {
  const cfg = JSON.parse(readFileSync(join(root, "hooks", "hooks.json"), "utf8"));
  const cmd = cfg.hooks.UserPromptSubmit[0].hooks[0];
  assert.equal(cmd.type, "command");
  assert.match(cmd.command, /\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/session-title\.mjs/);
});
