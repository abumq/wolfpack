import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "said.mjs");

const T = (minute) => new Date(Date.UTC(2026, 11, 30, 8, minute)).toISOString();
const human = (minute, content, more = {}) => ({ type: "user", timestamp: T(minute), origin: { kind: "human" }, message: { content }, ...more });
const lead = { type: "user", isMeta: true, timestamp: T(0), message: { content: [{ type: "text", text: "Base directory for this skill: /x/workon/skills/start" }] } };
const notes = { type: "assistant", timestamp: T(1), message: { content: [{ type: "tool_use", id: "w", name: "Write", input: { file_path: "/home/u/.workon/shop/csv-export/progress.md" } }] } };
const report = (minute, text) => ({ type: "assistant", timestamp: T(minute), message: { content: [{ type: "text", text }] } });

function setup(t) {
  const home = mkdtempSync(join(tmpdir(), "workon-said-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const project = join(home, "projects", "-shop");
  mkdirSync(project, { recursive: true });
  const save = (id, entries) => {
    const file = join(project, `${id}.jsonl`);
    writeFileSync(file, entries.map((e) => (typeof e === "string" ? e : JSON.stringify(e))).join("\n"));
    return file;
  };
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8", env: { ...process.env, CLAUDE_CONFIG_DIR: home } });
  return { save, run };
}

test("prints the user's words, the task and the latest report", (t) => {
  const s = setup(t);
  s.save("one", [lead, notes, { type: "custom-title", customTitle: "CSV export" }, human(5, "it is released now"), report(6, "First."), report(7, "Slice 2 is done.")]);
  const { stdout, status } = s.run();
  assert.equal(status, 0);
  assert.match(stdout, /## CSV export\nTasks: shop \/ csv-export/);
  assert.match(stdout, /\d{4}-\d\d-\d\d \d\d:\d\d: it is released now/);
  assert.match(stdout, /Latest report, .*: Slice 2 is done\./);
  assert.doesNotMatch(stdout, /First\./);
});

test("leaves out agents, notifications, summaries and reminders", (t) => {
  const s = setup(t);
  s.save("one", [
    lead,
    notes,
    human(2, "real words <system-reminder>HIDDEN-A</system-reminder>"),
    human(3, "HIDDEN-B", { origin: { kind: "peer" } }),
    human(3, "HIDDEN-C", { isMeta: true }),
    human(3, "HIDDEN-D", { isSidechain: true }),
    human(3, "HIDDEN-E", { origin: undefined, isCompactSummary: true }),
    human(3, "<task-notification>HIDDEN-F</task-notification>", { origin: undefined }),
    { type: "attachment", timestamp: T(4), attachment: { type: "queued_command", prompt: "HIDDEN-G", origin: { kind: "peer" } } },
  ]);
  const { stdout } = s.run();
  assert.match(stdout, /real words/);
  assert.doesNotMatch(stdout, /HIDDEN/);
});

test("includes messages sent mid-turn, answers to questions, and older transcripts without an origin", (t) => {
  const s = setup(t);
  s.save("one", [
    lead,
    notes,
    { type: "attachment", timestamp: T(2), attachment: { type: "queued_command", prompt: "sent while busy", origin: { kind: "human" } } },
    { type: "assistant", timestamp: T(3), message: { content: [{ type: "tool_use", id: "q", name: "AskUserQuestion", input: {} }] } },
    { type: "user", timestamp: T(4), message: { content: [{ type: "tool_result", tool_use_id: "q", content: `${"long question ".repeat(100)}Keep them` }] } },
    { type: "user", timestamp: T(5), message: { content: [{ type: "tool_result", tool_use_id: "other", content: "TOOL-OUTPUT" }] } },
    human(6, "no origin here", { origin: undefined }),
    human(7, "<command-name>/workon:start</command-name><command-args>csv-export</command-args>"),
  ]);
  const { stdout } = s.run();
  assert.match(stdout, /sent while busy/);
  assert.match(stdout, /\(answered a question\) long question .*Keep them/);
  assert.match(stdout, /no origin here/);
  assert.match(stdout, /: \/workon:start csv-export/);
  assert.doesNotMatch(stdout, /TOOL-OUTPUT/);
});

test("shows a continued session's messages once, and says how many it left out", (t) => {
  const s = setup(t);
  s.save("old", [lead, notes, human(2, "first"), human(3, "second")]);
  s.save("new", [lead, notes, human(2, "first"), human(3, "second"), human(9, "third")]);
  assert.equal(s.run().stdout.match(/: first/g).length, 1);
  assert.match(s.run("--last", "1").stdout, /\(2 earlier messages left out\)\n- .*: third/);
});

test("skips broken lines, other sessions and old ones", (t) => {
  const s = setup(t);
  s.save("other", [human(2, "UNRELATED")]);
  s.save("no-task", [lead, human(2, "NO-TASK")]);
  s.save("quotes-it", [notes, human(2, "UNRELATED: Base directory for this skill: /x/workon/skills/start")]);
  const old = s.save("old", [lead, notes, human(2, "OLD")]);
  utimesSync(old, new Date(Date.now() - 20 * 86_400_000), new Date(Date.now() - 20 * 86_400_000));
  assert.equal(s.run().status, 3);
  s.save("good", ["{broken", "null", lead, notes, human(2, "still read")]);
  const { stdout } = s.run();
  assert.match(stdout, /still read/);
  assert.doesNotMatch(stdout, /UNRELATED|NO-TASK|OLD/);
  assert.match(s.run("--days", "30").stdout, /OLD/);
});

test("refuses unknown options", (t) => {
  const s = setup(t);
  for (const args of [["--weeks", "2"], ["--days"], ["--days", "x"], ["7"]]) assert.equal(s.run(...args).status, 2);
});
