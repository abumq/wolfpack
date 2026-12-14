// A guide split into modules: one overview blueprint with a "modules" list, and one
// blueprint per module at modules/<id>/blueprint.json under the overview's folder.
// Each blueprint renders to its own index.html; a sidebar links them.

import { existsSync, readdirSync, renameSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { checkBlueprint, loadAnimations, readBlueprint } from "./check.mjs";

const arr = (v) => (Array.isArray(v) ? v : []);
export const modulePath = (rootDir, id) => join(rootDir, "modules", id, "blueprint.json");

// Before 0.10 a blueprint was saved as model.json. Says whether a folder holds
// a blueprint under either name.
export const hasBlueprint = (dir) => existsSync(join(dir, "blueprint.json")) || existsSync(join(dir, "model.json"));

// Renames model.json to blueprint.json in a guide's folder and in each
// modules/<id>/ under it, unless blueprint.json is already there. Returns the
// files renamed.
export function migrateLegacy(dir) {
  const moved = [];
  const one = (d) => {
    const from = join(d, "model.json");
    const to = join(d, "blueprint.json");
    if (existsSync(from) && !existsSync(to)) {
      renameSync(from, to);
      moved.push(to);
    }
  };
  one(dir);
  const mods = join(dir, "modules");
  if (existsSync(mods)) for (const e of readdirSync(mods, { withFileTypes: true })) if (e.isDirectory()) one(join(mods, e.name));
  return moved;
}

function tryRead(path) {
  try {
    return readBlueprint(path);
  } catch {
    return null;
  }
}

// Finds the overview blueprint of the set that the given blueprint belongs to.
// Returns its path, or null for a blueprint that is not part of a set.
export function findRoot(blueprintPath) {
  const path = resolve(blueprintPath);
  const blueprint = tryRead(path);
  if (blueprint && Array.isArray(blueprint.modules)) return path;
  const moduleDir = dirname(path);
  const modulesDir = dirname(moduleDir);
  if (basename(path) !== "blueprint.json" || basename(modulesDir) !== "modules") return null;
  const rootPath = join(dirname(modulesDir), "blueprint.json");
  const root = existsSync(rootPath) && tryRead(rootPath);
  if (root && arr(root.modules).some((m) => m && m.id === basename(moduleDir))) return rootPath;
  return null;
}

// Reads the overview blueprint and every module blueprint it lists. Read errors go in
// errors; a missing module is an error, since its page would be a dead link.
export function loadSet(rootPath) {
  const errors = [];
  const root = { id: null, path: resolve(rootPath), blueprint: readBlueprint(rootPath) };
  const dir = dirname(root.path);
  const modules = [];
  for (const m of arr(root.blueprint.modules)) {
    if (!m || typeof m.id !== "string") continue;
    const path = modulePath(dir, m.id);
    if (!existsSync(path)) {
      errors.push(`module "${m.id}": ${relative(process.cwd(), path) || path} does not exist; write its blueprint, or remove it from modules`);
      continue;
    }
    try {
      modules.push({ id: m.id, entry: m, path, blueprint: readBlueprint(path) });
    } catch (e) {
      errors.push(`module "${m.id}": ${e.message}`);
    }
  }
  return { dir, root, modules, errors };
}

// Checks every blueprint of the set. Messages from a module start with [<id>].
export function checkSet(set) {
  const ids = arr(set.root.blueprint.modules).map((m) => m && m.id).filter(Boolean);
  const out = { errors: [...set.errors], warnings: [], hints: [], layouts: {} };
  const add = (prefix, r) => {
    out.errors.push(...r.errors.map((m) => prefix + m));
    out.warnings.push(...r.warnings.map((m) => prefix + m));
    out.hints.push(...(r.hints || []).map((m) => prefix + m));
  };
  for (const page of [set.root, ...set.modules]) {
    const prefix = page.id ? `[${page.id}] ` : "[overview] ";
    if (page.id && page.blueprint.modules !== undefined) out.errors.push(`${prefix}a module can't have modules of its own; a guide has one level of modules`);
    if (page.id && page.blueprint.accent !== undefined && page.blueprint.accent !== set.root.blueprint.accent) out.warnings.push(`${prefix}accent "${page.blueprint.accent}" is ignored: every page of a guide uses the overview blueprint's accent`);
    const r = checkBlueprint(page.blueprint, { modules: ids, current: page.id });
    add(prefix, r);
    add(prefix, loadAnimations(page.blueprint, dirname(page.path)));
    out.layouts[page.id || ""] = r.layout;
  }
  return out;
}

const href = (fromDir, toFile) => relative(fromDir, toFile).split(sep).join("/") || "index.html";

// The sidebar data that the page renders: links relative to the page itself,
// so the folder can move or be published as a whole.
export function navFor(set, page, pageFile) {
  const from = dirname(pageFile);
  const titles = new Map(set.modules.map((m) => [m.id, m.blueprint.title]));
  return {
    current: page.id,
    root: { title: set.root.blueprint.title, href: href(from, join(set.dir, "index.html")) },
    modules: arr(set.root.blueprint.modules)
      .filter((m) => m && titles.has(m.id))
      .map((m) => ({ id: m.id, title: m.title || titles.get(m.id), summary: m.summary || "", href: href(from, join(set.dir, "modules", m.id, "index.html")) })),
  };
}

// The page file of each blueprint: index.html beside it, so the relative links
// between the pages hold.
export function pagesOf(set) {
  return [
    { page: set.root, file: join(set.dir, "index.html") },
    ...set.modules.map((m) => ({ page: m, file: join(dirname(m.path), "index.html") })),
  ];
}
