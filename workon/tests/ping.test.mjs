import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const script = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "ping.mjs");

// A home folder of its own, so a test never sends with the real config.
function setup(t, config) {
  const home = mkdtempSync(join(tmpdir(), "workon-ping-"));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(join(home, ".workon"));
  if (config !== undefined) writeFileSync(join(home, ".workon", "config.json"), typeof config === "string" ? config : JSON.stringify(config));
  const run = (input = "", ...args) => spawnSync(process.execPath, [script, ...args], { input, encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home } });
  return { home, run, sent: join(home, "sent") };
}

const save = (file) => [process.execPath, "-e", `require("fs").writeFileSync(${JSON.stringify(file)}, require("fs").readFileSync(0))`];

function sender(t) {
  const s = setup(t);
  writeFileSync(join(s.home, ".workon", "config.json"), JSON.stringify({ ping: save(s.sent) }));
  return s;
}

test("sends the message as it is, with nothing run by a shell", (t) => {
  const s = sender(t);
  const message = `app / csv-export needs you\n$(touch ${s.home}/bad) \`touch ${s.home}/bad\` "quotes"`;
  const r = s.run(`${message}\n`);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(readFileSync(s.sent, "utf8"), message);
  assert.equal(existsSync(join(s.home, "bad")), false);
});

test("cuts a long message", (t) => {
  const s = sender(t);
  s.run("x".repeat(5000));
  assert.equal(readFileSync(s.sent, "utf8").length, 1500);
});

test("sends nothing for an empty message or --check", (t) => {
  const s = sender(t);
  assert.equal(s.run("  \n").status, 2);
  const check = s.run("hello", "--check");
  assert.equal(check.status, 0);
  assert.match(check.stdout, /^ping command: /);
  assert.equal(existsSync(s.sent), false);
});

test("exits with 3 when no ping is set up", (t) => {
  for (const config of [undefined, {}]) {
    const r = setup(t, config).run("hi");
    assert.equal(r.status, 3);
    assert.match(r.stderr, /no ping is set up/);
  }
});

test("explains a bad config and a failed command", (t) => {
  const cases = [
    ["{", /not valid JSON/],
    [{ ping: "fox slack" }, /must be a list/],
    [{ ping: ["workon-no-such-command"] }, /command not found/],
    [{ ping: [process.execPath, "-e", "console.error('no token'); process.exit(4)"] }, /failed: no token/],
  ];
  for (const [config, expected] of cases) {
    const r = setup(t, config).run("hi");
    assert.equal(r.status, 1);
    assert.match(r.stderr, expected);
  }
});
