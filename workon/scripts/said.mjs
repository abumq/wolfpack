#!/usr/bin/env node
// Usage: node said.mjs [--days 7] [--last 12]
//
// Prints what the user said in recent workon sessions, with the time, and each
// session's latest report. Notebooks miss things the user only mentions in
// chat, such as "it's released". Read-only.
//
// It reads Claude Code's transcripts under ~/.claude/projects (or
// $CLAUDE_CONFIG_DIR). Their format isn't documented and may change, so
// anything it doesn't recognise is skipped, and finding nothing exits with 3.
//
// Exit codes: 0 printed, 2 wrong use, 3 no workon sessions found.

import { readFileSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";

const options = { days: 7, last: 12 };
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  const name = args[i].replace(/^--/, "");
  const value = Number(args[i + 1]);
  if (!args[i].startsWith("--") || !Object.hasOwn(options, name) || !(value > 0)) {
    console.error("usage: node said.mjs [--days 7] [--last 12]");
    process.exit(2);
  }
  options[name] = value;
}

const LEADS = /^Base directory for this skill: [^"\n]*[\\/]skills[\\/]+(start|research)\b/;
// Answers come with the questions they belong to, so they get more room.
const ANSWERED = "(answered a question)";
const NOTEBOOK = /\.workon[\\/]+([\w.-]+)[\\/]+([\w.-]+)[\\/]+[\w.-]/g;

const list = (dir) => {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
};

function recentTranscripts() {
  const root = join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "projects");
  const oldest = Date.now() - options.days * 86_400_000;
  const files = [];
  for (const project of list(root)) {
    for (const name of list(join(root, project))) {
      if (!name.endsWith(".jsonl")) continue;
      const file = join(root, project, name);
      try {
        if (statSync(file).mtimeMs >= oldest) files.push(file);
      } catch {}
    }
  }
  return files;
}

const textOf = (content) =>
  typeof content === "string" ? content : Array.isArray(content) ? content.filter((b) => b?.type === "text").map((b) => b.text).join("\n") : "";

function clean(text) {
  const command = text.match(/<command-name>([^<]*)<\/command-name>/);
  if (command) return `${command[1]} ${text.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1] ?? ""}`.trim();
  return text.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, "").trim();
}

// Agents, other sessions and notifications also arrive as "user" messages.
// Newer transcripts say where a message came from; older ones need a guess.
function fromUser(entry) {
  if (entry.isMeta || entry.isSidechain || entry.isCompactSummary) return false;
  const kind = (entry.origin ?? entry.attachment?.origin)?.kind;
  if (kind) return kind === "human";
  const text = clean(textOf(entry.message?.content ?? entry.attachment?.prompt));
  return !/^(<|Another Claude session|\[SYSTEM|This session is being continued|\[Request interrupted)/.test(text);
}

function read(file) {
  let raw;
  try {
    raw = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  if (!raw.includes("Base directory for this skill: ")) return null;

  const session = { id: basename(file, ".jsonl"), title: "", cwd: "", said: [], report: null };
  const questions = new Set();
  let leads = false;
  const say = (at, text) => text && session.said.push({ at, text });
  const counts = new Map();
  for (const line of raw.split("\n")) {
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (!entry || typeof entry !== "object") continue;
    session.title = entry.customTitle || (entry.type === "ai-title" && entry.aiTitle) || session.title;
    session.cwd ||= entry.cwd || "";
    const at = Date.parse(entry.timestamp);
    if (Number.isNaN(at)) continue;
    const content = entry.message?.content;

    if (entry.type === "assistant" && !entry.isSidechain && Array.isArray(content)) {
      for (const block of content) {
        if (block?.type !== "tool_use") continue;
        if (block.name === "AskUserQuestion") questions.add(block.id);
        for (const [, repository, task] of JSON.stringify(block.input ?? "").matchAll(NOTEBOOK)) {
          const name = `${repository} / ${task}`;
          counts.set(name, (counts.get(name) ?? 0) + 1);
        }
      }
      const text = textOf(content).trim();
      if (text) session.report = { at, text };
    } else if (entry.type === "user") {
      leads ||= LEADS.test(textOf(content));
      if (Array.isArray(content)) {
        for (const block of content) {
          if (block?.type === "tool_result" && questions.has(block.tool_use_id)) say(at, `${ANSWERED} ${textOf(block.content).trim()}`);
        }
      }
      if (fromUser(entry)) say(at, clean(textOf(content)));
    } else if (entry.type === "attachment" && entry.attachment?.type === "queued_command" && fromUser(entry)) {
      say(at, clean(textOf(entry.attachment.prompt)));
    }
  }
  if (!leads) return null;
  session.tasks = [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name).slice(0, 3);
  return session;
}

const two = (n) => String(n).padStart(2, "0");
const when = (ms) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`;
};
const short = (text, max) => {
  const line = text.replace(/\s+/g, " ");
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
};

const sessions = recentTranscripts().map(read).filter((s) => s?.tasks.length && s.said.length);
if (!sessions.length) {
  console.error("no recent workon sessions found");
  process.exit(3);
}

// A continued session starts as a copy of the earlier one: show each message once,
// in the newest session that has it.
const lastMoved = (s) => Math.max(s.report?.at ?? 0, s.said.at(-1)?.at ?? 0);
sessions.sort((a, b) => lastMoved(b) - lastMoved(a));
const seen = new Set();
for (const s of sessions) {
  s.said = s.said.sort((a, b) => a.at - b.at).filter(({ text }, i, all) => {
    const key = `${Math.round(all[i].at / 60_000)} ${text}`;
    return !seen.has(key) && seen.add(key);
  });
}

console.log(`Read at ${when(Date.now())}. Times are local.`);
for (const s of sessions) {
  if (!s.said.length) continue;
  console.log(`\n## ${s.title || "(no title)"}\nTasks: ${s.tasks.join(", ")}\nSession: ${s.id}, in ${s.cwd || "unknown"}\n\nThe user said:`);
  if (s.said.length > options.last) console.log(`- (${s.said.length - options.last} earlier messages left out)`);
  for (const { at, text } of s.said.slice(-options.last)) console.log(`- ${when(at)}: ${short(text, text.startsWith(ANSWERED) ? 4000 : 500)}`);
  if (s.report) console.log(`\nLatest report, ${when(s.report.at)}: ${short(s.report.text, 900)}`);
}
