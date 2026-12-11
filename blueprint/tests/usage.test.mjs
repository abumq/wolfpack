import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { addUsage, builtBlueprints, builtPages, costOf, countRun, findRunStart, priceOf, rebuildPages, recordCounted } from "../skills/unfold/scripts/lib/usage.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const hook = join(root, "hooks", "record-usage.mjs");
const tmp = () => realpathSync(mkdtempSync(join(tmpdir(), "blueprint-")));
const SESSION = "11111111-2222-3333-4444-555555555555";

let n = 0;
const at = (min) => new Date(Date.UTC(2026, 11, 10, 10, min)).toISOString();
const user = (text, min, extra = {}) => ({ type: "user", uuid: `u${++n}`, sessionId: SESSION, timestamp: at(min), message: { role: "user", content: text }, ...extra });
const toolResult = (min) => ({ type: "user", uuid: `r${++n}`, sessionId: SESSION, timestamp: at(min), message: { role: "user", content: [{ type: "tool_result", tool_use_id: "t", content: "ok" }] } });
const assistant = (id, min, usage, content = [{ type: "text", text: "…" }], model = "claude-opus-5-5", cwd = "/repo") => ({
  type: "assistant", uuid: `a${++n}`, sessionId: SESSION, timestamp: at(min), cwd,
  message: { id, model, role: "assistant", content, usage },
});
const use = (o) => ({ input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 0 }, ...o });
const bash = (command) => [{ type: "tool_use", id: `t${++n}`, name: "Bash", input: { command } }];
const write = (path) => [{ type: "tool_use", id: `t${++n}`, name: "Write", input: { file_path: path, content: "{}" } }];
const jsonl = (entries) => entries.map((e) => JSON.stringify(e)).join("\n") + "\n";

// A project folder with a transcript and its sub-agents, in Claude Code's layout.
function session(dir, main, agents = []) {
  const path = join(dir, `${SESSION}.jsonl`);
  writeFileSync(path, jsonl(main));
  agents.forEach((a, i) => {
    mkdirSync(join(dir, SESSION, "subagents"), { recursive: true });
    writeFileSync(join(dir, SESSION, "subagents", `agent-${i}.jsonl`), jsonl(a));
  });
  return path;
}

test("prices match model ids with suffixes and fast mode", () => {
  assert.equal(priceOf("claude-opus-5-5").input, 4);
  assert.equal(priceOf("claude-opus-5-5[1m]").input, 4);
  assert.equal(priceOf("claude-opus-5").input, 5, "opus-5 is not opus-5-5");
  assert.equal(priceOf("claude-sonnet-5-5-20261001").output, 10);
  assert.equal(priceOf("gpt-9"), null);
  const one = { requests: 1, input: 1e6, output: 1e6, cacheWrite5m: 1e6, cacheWrite1h: 1e6, cacheRead: 1e6 };
  // 4 + 20 + 4*1.25 + 4*2 + 0.2
  assert.equal(costOf({ "claude-opus-5-5": one }).usd, 37.2);
  assert.equal(costOf({ "claude-opus-5-5 (fast)": one }).usd, 74.4);
  assert.deepEqual(costOf({ "gpt-9": one }).unpriced, ["gpt-9"]);
});

test("usage counts each message once, split by cache duration", () => {
  const u = use({ input_tokens: 10, output_tokens: 100, cache_read_input_tokens: 1000, cache_creation_input_tokens: 500, cache_creation: { ephemeral_5m_input_tokens: 200, ephemeral_1h_input_tokens: 300 } });
  const entries = [assistant("m1", 1, u), assistant("m1", 1, u), assistant("m2", 2, u), assistant("m3", 3, use({ output_tokens: 5, speed: "fast" }))];
  const m = addUsage(entries, 0);
  assert.deepEqual(m["claude-opus-5-5"], { requests: 2, input: 20, output: 200, cacheWrite5m: 400, cacheWrite1h: 600, cacheRead: 2000 });
  assert.equal(m["claude-opus-5-5 (fast)"].output, 5);
});

test("a run starts at the last unfold or preview command or Skill call", () => {
  const entries = [
    user("<command-message>blueprint:unfold</command-message>\n<command-name>/blueprint:unfold</command-name>\n<command-args>billing</command-args>", 0),
    user("something else", 5),
    assistant("m1", 6, use({}), [{ type: "tool_use", id: "s", name: "Skill", input: { skill: "blueprint:unfold", args: "search" } }]),
    assistant("m2", 7, use({}), [{ type: "tool_use", id: "s2", name: "Skill", input: { skill: "blueprint:preview" } }]),
  ];
  assert.deepEqual(findRunStart(entries), { index: 3, skill: "preview" });
  assert.deepEqual(findRunStart(entries.slice(0, 3)), { index: 2, skill: "unfold" });
  assert.deepEqual(findRunStart(entries.slice(0, 2)), { index: 0, skill: "unfold" });
  assert.equal(findRunStart([user("explain unfold", 0)]).index, -1);
  assert.equal(findRunStart([assistant("m9", 1, use({}), [{ type: "tool_use", id: "x", name: "Skill", input: { skill: "other:unfold" } }])]).index, -1, "another plugin's skill");
});

test("a research run starts at its command and counts unfold builds", () => {
  const entries = [
    user("<command-message>blueprint:research</command-message>\n<command-name>/blueprint:research</command-name>\n<command-args>chat delivery</command-args>", 0),
    assistant("m1", 1, use({}), bash("node /p/skills/unfold/scripts/build.mjs .blueprint/chat/blueprint.json .blueprint/chat/index.html")),
  ];
  assert.deepEqual(findRunStart(entries), { index: 0, skill: "research" });
  const skillCall = [assistant("m2", 2, use({}), [{ type: "tool_use", id: "s", name: "Skill", input: { skill: "blueprint:research" } }])];
  assert.deepEqual(findRunStart(skillCall), { index: 0, skill: "research" });
});

test("build commands give the blueprint paths", () => {
  const entries = [
    assistant("m1", 1, use({}), bash("node /p/skills/unfold/scripts/build.mjs .blueprint/billing/blueprint.json .blueprint/billing/index.html"), "claude-opus-5-5", "/repo"),
    assistant("m2", 2, use({}), bash("cd /repo/docs && node \"/p/skills/unfold/scripts/build.mjs\" arch/blueprint.json --strict"), "claude-opus-5-5", "/repo"),
    assistant("m3", 3, use({}), bash("node /p/skills/unfold/scripts/validate.mjs x/blueprint.json")),
    assistant("m4", 4, use({}), bash("node /p/skills/preview/scripts/build.mjs out/")),
  ];
  assert.deepEqual(builtBlueprints(entries, 0), ["/repo/.blueprint/billing/blueprint.json", "/repo/docs/arch/blueprint.json"]);
  assert.deepEqual(builtBlueprints(entries, 0, "preview"), ["/repo/out"]);
  const out = [assistant("m5", 5, use({}), bash("node /p/skills/preview/scripts/build.mjs --out /tmp/page.html cmp/ --strict"))];
  assert.deepEqual(builtBlueprints(out, 0, "preview"), ["/repo/cmp"]);
});

test("build commands give the page each one wrote", () => {
  const entries = [
    assistant("m1", 1, use({}), bash("node /p/skills/unfold/scripts/build.mjs .blueprint/billing/blueprint.json .blueprint/billing/index.html --strict"), "claude-opus-5-5", "/repo"),
    assistant("m2", 2, use({}), bash("node /p/skills/unfold/scripts/build.mjs docs/blueprint.json && open docs/index.html"), "claude-opus-5-5", "/repo"),
  ];
  assert.deepEqual(builtPages(entries, 0), [
    { blueprint: "/repo/.blueprint/billing/blueprint.json", out: "/repo/.blueprint/billing/index.html" },
    { blueprint: "/repo/docs/blueprint.json", out: null },
  ]);
});

test("after recording, the run's pages are built again and name its models", () => {
  const dir = tmp();
  const guide = join(dir, "guide");
  cpSync(join(root, "examples", "photo-sharing-unfold"), guide, { recursive: true, filter: (s) => !s.endsWith("index.html") });
  const page = join(dir, "out", "page.html");
  const build = join(root, "skills", "unfold", "scripts", "build.mjs");
  execFileSync(process.execPath, [build, join(guide, "blueprint.json"), page], { stdio: "ignore" });
  const path = session(dir, [
    user("<command-name>/blueprint:unfold</command-name>", 0),
    assistant("m1", 1, use({ output_tokens: 900 }), bash(`node ${build} ${guide}/blueprint.json ${page}`)),
  ]);
  const counted = countRun(path, { sessionId: SESSION });
  assert.deepEqual(counted.pages, [{ blueprint: join(guide, "blueprint.json"), out: page }]);
  assert.ok(!readFileSync(page, "utf8").includes('"runs"'));
  recordCounted(counted);
  assert.deepEqual(rebuildPages(counted), [join(guide, "blueprint.json")]);
  assert.ok(readFileSync(page, "utf8").includes('"claude-opus-5-5"'), "the rebuilt page carries the run");
  // A page that was never written is not made.
  const gone = { ...counted, pages: [{ blueprint: join(guide, "blueprint.json"), out: join(dir, "missing.html") }] };
  assert.deepEqual(rebuildPages(gone), []);
  assert.deepEqual(rebuildPages({ ...counted, skill: "preview" }), []);
});

test("a run with modules records the total and each module's share", () => {
  const dir = tmp();
  const guide = join(dir, "guide");
  cpSync(join(root, "examples", "photo-sharing-modules"), guide, { recursive: true, filter: (s) => !s.endsWith("index.html") });
  const u = (o) => use({ output_tokens: o });
  const main = [
    user("<command-name>/blueprint:unfold</command-name>", 0),
    assistant("m1", 1, u(1000)),
    toolResult(2),
    assistant("m2", 20, u(2000), bash(`node /p/skills/unfold/scripts/build.mjs ${guide}/blueprint.json`)),
  ];
  const agents = [
    [user("write accounts", 3, { isSidechain: true }), assistant("s1", 4, u(500), write(`${guide}/modules/accounts/blueprint.json`), "claude-sonnet-5-5")],
    [user("write uploads", 3, { isSidechain: true }), assistant("s2", 5, u(700), write(`${guide}/modules/uploads/blueprint.json`))],
  ];
  const path = session(dir, main, agents);
  const counted = countRun(path, { sessionId: SESSION });
  assert.equal(counted.total.subagents, 2);
  assert.equal(counted.total.models["claude-opus-5-5"].output, 3700);
  assert.equal(counted.total.models["claude-sonnet-5-5"].output, 500);
  assert.equal(counted.total.costUsd, Math.round((3700 * 20 + 500 * 10) / 1e4) / 100);

  const written = recordCounted(counted);
  assert.equal(written.length, 3);
  const overview = JSON.parse(readFileSync(join(guide, "blueprint.json"), "utf8")).generated.runs;
  assert.equal(overview.length, 1);
  assert.deepEqual(Object.keys(overview[0].modules), ["accounts", "uploads"]);
  assert.equal(overview[0].prices, "2026-11");
  const accounts = JSON.parse(readFileSync(join(guide, "modules", "accounts", "blueprint.json"), "utf8")).generated.runs[0];
  assert.equal(accounts.share, "module");
  assert.deepEqual(Object.keys(accounts.models), ["claude-sonnet-5-5"]);

  // Building again in the same run replaces its entry instead of adding one.
  recordCounted(countRun(path, { sessionId: SESSION }));
  assert.equal(JSON.parse(readFileSync(join(guide, "blueprint.json"), "utf8")).generated.runs.length, 1);
});

test("the hook writes only when the turn that ended built a blueprint", () => {
  const dir = tmp();
  const bp = join(dir, "blueprint.json");
  writeFileSync(bp, JSON.stringify({ title: "T", generated: { date: "2026-12-10" }, nodes: [] }));
  const built = [
    user("<command-name>/blueprint:unfold</command-name>", 0),
    assistant("m1", 1, use({ output_tokens: 10 }), bash(`node /p/skills/unfold/scripts/build.mjs ${bp}`)),
  ];
  const run = (entries, env = {}) => {
    const path = session(dir, entries);
    execFileSync(process.execPath, [hook], { input: JSON.stringify({ session_id: SESSION, transcript_path: path, hook_event_name: "Stop" }), env: { ...process.env, ...env } });
    return JSON.parse(readFileSync(bp, "utf8")).generated;
  };
  assert.equal(run(built, { BLUEPRINT_NO_USAGE: "1" }).runs, undefined, "off with BLUEPRINT_NO_USAGE");
  assert.equal(run(built).runs[0].models["claude-opus-5-5"].output, 10);
  assert.equal(run(built).date, "2026-12-10", "the rest of generated stays");
  const later = [...built, user("now something unrelated", 30), assistant("m2", 31, use({ output_tokens: 99 }))];
  assert.equal(run(later).runs[0].models["claude-opus-5-5"].output, 10, "a turn without a build changes nothing");
});

test("the hook ignores sessions without unfold, and bad input", () => {
  const dir = tmp();
  const path = session(dir, [user("hello", 0), assistant("m1", 1, use({ output_tokens: 10 }))]);
  assert.equal(countRun(path), null);
  assert.equal(execFileSync(process.execPath, [hook], { input: "not json" , encoding: "utf8" }), "");
});

test("a preview run records in change.json, not in the models", () => {
  const dir = tmp();
  const cmp = join(dir, "photos--vs-pr-42");
  cpSync(join(root, "examples", "photo-sharing-preview"), cmp, { recursive: true, filter: (s) => !s.endsWith("index.html") });
  const model = (f) => readFileSync(join(cmp, f), "utf8");
  const before = { current: model("current.json"), after: model("after.json") };
  const main = [
    user("<command-name>/blueprint:preview</command-name>", 0),
    // The baseline check build of unfold is part of the run, not its target.
    assistant("m1", 1, use({ output_tokens: 40 }), bash(`node /p/skills/unfold/scripts/build.mjs ${cmp}/current.json ${cmp}/current-check.html`)),
    assistant("m2", 2, use({ output_tokens: 60 }), bash(`node /p/skills/preview/scripts/build.mjs ${cmp}`)),
  ];
  const counted = countRun(session(dir, main), { sessionId: SESSION });
  assert.equal(counted.skill, "preview");
  assert.deepEqual(recordCounted(counted), [join(cmp, "change.json")]);
  const change = JSON.parse(model("change.json"));
  assert.equal(change.runs[0].models["claude-opus-5-5"].output, 100);
  assert.equal(change.label, "PR #42", "the rest of change.json stays");
  assert.equal(model("current.json"), before.current);
  assert.equal(model("after.json"), before.after);
  execFileSync("node", [join(root, "skills", "preview", "scripts", "build.mjs"), cmp, "--strict"], { stdio: "pipe" });
});

