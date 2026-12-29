// Reads a command from the workon config, ~/.workon/config.json:
//
//   { "ping": ["fox", "slack"], "ask": ["fox", "ask", "--dest", "ask"] }
//
// A command is a list of words. It runs without a shell.

import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export const configPath = () => join(homedir(), ".workon", "config.json");

// Returns { command }, or { missing } when it isn't set up, or { error }.
export function readCommand(key, example) {
  const file = configPath();
  const hint = `Set one in ${file}, for example ${JSON.stringify({ [key]: example })}`;
  if (!existsSync(file)) return { missing: `no ${key} is set up. ${hint}` };
  let command;
  try {
    command = JSON.parse(readFileSync(file, "utf8"))?.[key];
  } catch (e) {
    return { error: `${file} is not valid JSON: ${e.message}` };
  }
  if (command == null) return { missing: `no ${key} is set up. ${hint}` };
  if (!Array.isArray(command) || !command.length || !command.every((p) => typeof p === "string" && p)) {
    return { error: `"${key}" in ${file} must be a list of words, for example ${JSON.stringify(example)}` };
  }
  return { command };
}
