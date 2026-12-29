import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "ask.mjs");
const QUESTION = "Which label reads better on the export button?";
const GOOD = ["--risk", "low", "--choice", "Export", "--choice", "Download"];

// Stands in for `fox ask`, in a home folder of its own: it records how it was
// called, then runs `body`. No test can reach the real config or Slack.
function setup(t, body, config) {
  const home = mkdtempSync(join(tmpdir(), "workon-ask-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(join(home, ".workon"));
  const calls = join(home, "call.json");
  const fake = join(home, "fake.cjs");
  writeFileSync(fake, `const fs = require("fs"); fs.writeFileSync(${JSON.stringify(calls)}, JSON.stringify({ args: process.argv.slice(2), question: fs.readFileSync(0, "utf8") }));\n${body || ""}`);
  const conf = config === undefined ? { ask: [process.execPath, fake] } : config;
  if (conf) writeFileSync(join(home, ".workon", "config.json"), JSON.stringify(conf));
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  return {
    env,
    calls,
    asked: () => existsSync(calls),
    call: () => JSON.parse(readFileSync(calls, "utf8")),
    run: (args = GOOD, input = QUESTION) => spawnSync(process.execPath, [script, ...args], { input, encoding: "utf8", env }),
  };
}

test("asks and prints the choice", (t) => {
  const s = setup(t, `console.log("Download")`);
  const r = s.run([...GOOD, "--timeout", "2h"]);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, "Download\n");
  assert.deepEqual(s.call(), { args: ["--timeout", "2h", "--choice", "Export", "--choice", "Download"], question: QUESTION });
});

test("refuses anything not marked low risk, and never asks it", (t) => {
  for (const risk of [[], ["--risk", "high"], ["--risk", "medium"], ["--risk", "LOW"], ["--risk", ""]]) {
    const s = setup(t, `console.log("Export")`);
    const r = s.run([...risk, "--choice", "Export", "--choice", "Download"]);
    assert.equal(r.status, 7, `${risk}`);
    assert.equal(r.stdout, "");
    assert.equal(s.asked(), false);
  }
});

test("refuses a risky question that was marked low by mistake", (t) => {
  const s = setup(t, `console.log("Yes")`);
  for (const q of ["Delete the old rows?", "Push to main?", "Store the API key in the file?", "Turn off authentication here?", "Is it fine to merge this?", "Deploy it now?", "Use the paid plan and update billing?"]) {
    assert.equal(s.run(["--risk", "low", "--choice", "Yes", "--choice", "No"], q).status, 7, q);
  }
  assert.equal(s.run(["--risk", "low", "--choice", "Keep", "--choice", "Remove all"], "What about the list?").status, 7);
  assert.equal(s.asked(), false);
});

test("only an answer exits 0", (t) => {
  for (const [code, expected] of [[1, 6], [2, 6], [3, 3], [4, 4], [5, 5], [130, 6]]) {
    const r = setup(t, `console.log("Export"); process.exit(${code})`).run();
    assert.equal(r.status, expected, `exit ${code}`);
    assert.equal(r.stdout, "");
  }
});

test("ignores an answer that isn't one of the choices", (t) => {
  for (const said of ["Something else", "Export\nDownload", "export", ""]) {
    const r = setup(t, `process.stdout.write(${JSON.stringify(`${said}\n`)})`).run();
    assert.equal(r.status, 6, said);
    assert.equal(r.stdout, "");
  }
});

test("says when it can't ask", (t) => {
  assert.match(setup(t, "", false).run().stderr, /no ask is set up/);
  assert.match(setup(t, "", { ping: ["x"] }).run().stderr, /no ask is set up/);
  assert.match(setup(t, "", { ask: "fox ask" }).run().stderr, /must be a list/);
  const r = setup(t, "", { ask: ["workon-no-such-command"] }).run();
  assert.equal(r.status, 6);
  assert.match(r.stderr, /command not found/);
});

test("checks its input", (t) => {
  const s = setup(t);
  const low = ["--risk", "low"];
  for (const args of [
    [...low, "--choice", "One"],
    [...low, "--choice", "Same", "--choice", "Same"],
    [...low, "--choice", "x".repeat(31), "--choice", "B"],
    [...GOOD, "--timeout", "5s"],
    [...GOOD, "--timeout", "soon"],
    [...GOOD, "--nope"],
  ]) assert.equal(s.run(args).status, 2, args.join(" "));
  assert.equal(s.run(GOOD, " \n").status, 2);
  assert.equal(s.asked(), false);
});

test("stopping it withdraws the question", { skip: process.platform === "win32" }, async (t) => {
  const s = setup(t, `process.on("SIGTERM", () => { fs.writeFileSync(__dirname + "/withdrawn", ""); process.exit(130); }); setInterval(() => {}, 1000); fs.writeFileSync(__dirname + "/ready", "");`);
  const p = spawn(process.execPath, [script, ...GOOD], { env: s.env, stdio: ["pipe", "ignore", "ignore"] });
  p.stdin.end(QUESTION);
  const ready = join(s.env.HOME, "ready");
  for (let i = 0; i < 200 && !existsSync(ready); i++) await new Promise((r) => setTimeout(r, 25));
  const done = new Promise((r) => p.on("exit", r));
  p.kill("SIGTERM");
  assert.equal(await done, 4);
  assert.equal(existsSync(join(s.env.HOME, "withdrawn")), true);
});
