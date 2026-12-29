#!/usr/bin/env node
// Usage: node ping.mjs < message        send the message
//        node ping.mjs --check          say what would be used, send nothing
//
// Sends a short message to the user with the command in the workon config:
//
//   ~/.workon/config.json   { "ping": ["fox", "slack"] }
//
// The command gets the message on its standard input. It runs without a shell,
// so nothing in a message can be read as a command.
//
// Exit codes: 0 sent, 1 failed, 2 wrong use, 3 no ping is set up.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const MAX = 1500;
const config = join(homedir(), ".workon", "config.json");

function stop(code, message) {
  console.error(message);
  process.exit(code);
}

const args = process.argv.slice(2);
if (args.length > 1 || (args.length && args[0] !== "--check")) stop(2, "usage: node ping.mjs [--check] < message");

const example = `Set one in ${config}, for example { "ping": ["fox", "slack"] }`;
if (!existsSync(config)) stop(3, `no ping is set up. ${example}`);

let ping;
try {
  ping = JSON.parse(readFileSync(config, "utf8"))?.ping;
} catch (e) {
  stop(1, `${config} is not valid JSON: ${e.message}`);
}
if (ping == null) stop(3, `no ping is set up. ${example}`);
if (!Array.isArray(ping) || !ping.length || !ping.every((p) => typeof p === "string" && p)) {
  stop(1, `"ping" in ${config} must be a list of words, for example ["fox", "slack"]`);
}

if (args[0] === "--check") {
  console.log(`ping command: ${ping.join(" ")}`);
  process.exit(0);
}

if (process.stdin.isTTY) stop(2, "usage: node ping.mjs [--check] < message");
let message = readFileSync(0, "utf8").trim();
if (!message) stop(2, "the message is empty");
if (message.length > MAX) message = `${message.slice(0, MAX - 1).trimEnd()}…`;

const run = spawnSync(ping[0], ping.slice(1), { input: message, encoding: "utf8", timeout: 30_000 });
if (run.error) {
  const why = { ENOENT: "command not found", ETIMEDOUT: "no answer after 30 seconds" }[run.error.code] || run.error.message;
  stop(1, `could not ping with "${ping[0]}": ${why}`);
}
if (run.status !== 0) stop(1, `"${ping[0]}" failed: ${(run.stderr || run.stdout || `exit ${run.status}`).trim().slice(0, 300)}`);
console.log("sent");
