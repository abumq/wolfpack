#!/usr/bin/env node
// Usage: node ask.mjs --risk low [--timeout 30m] --choice A --choice B < question
//        node ask.mjs --check       say what would be used, ask nothing
//
// Asks the user a LOW-RISK question away from the session, for example with
// buttons in Slack, and prints the choice they made. Uses the "ask" command in
// the workon config:
//
//   ~/.workon/config.json   { "ask": ["fox", "ask", "--dest", "ask"] }
//
// The command gets --timeout and --choice flags and the question on its
// standard input, and prints the choice. It runs without a shell.
//
// Risky and security questions are answered in the Claude session only. This
// script refuses a question that isn't marked --risk low, or that has a word
// in it that suggests otherwise. The word list is a safety net for a wrong
// label, not a definition of what is risky.
//
// Exit codes. Only 0 is an answer; every other code means nothing was decided.
//   0  answered: the choice is on stdout ("No" also exits 0)
//   2  wrong use
//   3  none of the choices
//   4  no answer in time
//   5  another question is open
//   6  can't ask this way: not set up, or it failed
//   7  refused: this has to be answered in the Claude session

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { readCommand } from "./lib/config.mjs";

const USAGE = "usage: node ask.mjs --risk low [--timeout 30m] --choice A --choice B < question";
const RISKY = new RegExp(
  "\\b(" +
    [
      "approv\\w*", "auth\\w*", "bill(s|ing)?", "bypass\\w*", "credentials?", "delet\\w*", "deploy\\w*", "destroy\\w*",
      "disabl\\w*", "drop(s|ped|ping)?", "encrypt\\w*", "eras\\w*", "force", "invoic\\w*", "irreversibl\\w*", "login",
      "merg(e|es|ed|ing)", "migrat\\w*", "overwrit\\w*", "passwords?", "pay(s|ing|ments?)?", "permissions?", "prod(uction)?",
      "public\\w*", "publish\\w*", "purchas\\w*", "purg\\w*", "push\\w*", "releas\\w*", "remov\\w*", "revok\\w*", "secrets?",
      "secur\\w*", "sudo", "tokens?", "truncat\\w*", "vulnerab\\w*", "wip(e|es|ed|ing)", "api keys?", "private", "privacy",
    ].join("|") +
    ")\\b",
  "i",
);

function stop(code, message) {
  console.error(message);
  process.exit(code);
}

let opts;
try {
  opts = parseArgs({
    options: { risk: { type: "string" }, timeout: { type: "string", default: "30m" }, choice: { type: "string", multiple: true, default: [] }, check: { type: "boolean" } },
  }).values;
} catch (e) {
  stop(2, `${e.message}\n${USAGE}`);
}

if (opts.check) {
  const found = readCommand("ask", ["fox", "ask", "--dest", "ask"]);
  if (!found.command) stop(6, found.missing || found.error);
  console.log(`ask command: ${found.command.join(" ")}`);
  process.exit(0);
}

// The risk comes first, so a mistake elsewhere can't hide it.
if (opts.risk !== "low") stop(7, "refused: only a question marked --risk low can be asked outside the Claude session. Ping the user and ask there.");

const wait = opts.timeout.match(/^(\d{1,6})(s|m|h)$/);
const seconds = wait ? Number(wait[1]) * { s: 1, m: 60, h: 3600 }[wait[2]] : 0;
if (seconds < 10 || seconds > 86400) stop(2, "--timeout must be between 10s and 24h, for example 30m");

const choices = opts.choice;
if (choices.length < 2 || choices.length > 10) stop(2, `give 2 to 10 choices\n${USAGE}`);
if (choices.some((c) => !c.trim() || c !== c.trim() || c.includes("\n") || [...c].length > 30)) stop(2, "each choice must be one line of 1 to 30 characters");
if (new Set(choices).size !== choices.length) stop(2, "the choices must differ");

if (process.stdin.isTTY) stop(2, USAGE);
const question = readFileSync(0, "utf8").trim();
if (!question) stop(2, "the question is empty");
if ([...question].length > 1500) stop(2, "the question is longer than 1500 characters");

const word = [question, ...choices].join("\n").match(RISKY);
if (word) stop(7, `refused: "${word[0]}" suggests a risky question. Ping the user and ask in the Claude session.`);

const found = readCommand("ask", ["fox", "ask", "--dest", "ask"]);
if (!found.command) stop(6, found.missing || found.error);

const [program, ...rest] = found.command;
const child = spawn(program, [...rest, "--timeout", opts.timeout, ...choices.flatMap((c) => ["--choice", c])], { stdio: ["pipe", "pipe", "pipe"] });
let out = "";
let err = "";
child.stdout.setEncoding("utf8").on("data", (d) => (out += d));
child.stderr.setEncoding("utf8").on("data", (d) => (err += d));
child.stdin.on("error", () => {});
child.stdin.end(question);

// Stopping this script withdraws the question, so its buttons stop working.
let withdrawn = false;
for (const s of ["SIGINT", "SIGTERM"]) {
  process.on(s, () => {
    withdrawn = true;
    child.kill("SIGTERM");
  });
}
let late = false;
const guard = setTimeout(() => {
  late = true;
  child.kill("SIGKILL");
}, (seconds + 60) * 1000);

child.on("error", (e) => {
  clearTimeout(guard);
  stop(6, `could not ask with "${program}": ${e.code === "ENOENT" ? "command not found" : e.message}`);
});
child.on("close", (code) => {
  clearTimeout(guard);
  if (withdrawn) stop(4, "withdrawn: the question is no longer open");
  if (late) stop(4, "no answer in time");
  if (code === 0) {
    const answer = out.replace(/\r?\n$/, "");
    if (!choices.includes(answer)) stop(6, `"${program}" returned something that isn't one of the choices, so it was ignored`);
    console.log(answer);
    process.exit(0);
  }
  const known = { 3: "none of the choices", 4: "no answer in time", 5: "another question is open" }[code];
  if (known) stop(code, known);
  stop(6, `"${program}" failed: ${(err || `exit ${code}`).trim().slice(0, 300)}`);
});
