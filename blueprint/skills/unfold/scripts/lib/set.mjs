// A guide split into modules: one overview model with a "modules" list, and one
// model per module at modules/<id>/model.json under the overview's folder.
// Each model renders to its own index.html; a sidebar links them.

import { existsSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { checkModel, loadAnimations, readModel } from "./check.mjs";

const arr = (v) => (Array.isArray(v) ? v : []);
export const modulePath = (rootDir, id) => join(rootDir, "modules", id, "model.json");

function tryRead(path) {
  try {
    return readModel(path);
  } catch {
    return null;
  }
}

// Finds the overview model of the set that the given model belongs to.
// Returns its path, or null for a model that is not part of a set.
export function findRoot(modelPath) {
  const path = resolve(modelPath);
  const model = tryRead(path);
  if (model && Array.isArray(model.modules)) return path;
  const moduleDir = dirname(path);
  const modulesDir = dirname(moduleDir);
  if (basename(path) !== "model.json" || basename(modulesDir) !== "modules") return null;
  const rootPath = join(dirname(modulesDir), "model.json");
  const root = existsSync(rootPath) && tryRead(rootPath);
  if (root && arr(root.modules).some((m) => m && m.id === basename(moduleDir))) return rootPath;
  return null;
}

// Reads the overview model and every module model it lists. Read errors go in
// errors; a missing module is an error, since its page would be a dead link.
export function loadSet(rootPath) {
  const errors = [];
  const root = { id: null, path: resolve(rootPath), model: readModel(rootPath) };
  const dir = dirname(root.path);
  const modules = [];
  for (const m of arr(root.model.modules)) {
    if (!m || typeof m.id !== "string") continue;
    const path = modulePath(dir, m.id);
    if (!existsSync(path)) {
      errors.push(`module "${m.id}": ${relative(process.cwd(), path) || path} does not exist; write its model, or remove it from modules`);
      continue;
    }
    try {
      modules.push({ id: m.id, entry: m, path, model: readModel(path) });
    } catch (e) {
      errors.push(`module "${m.id}": ${e.message}`);
    }
  }
  return { dir, root, modules, errors };
}

// Checks every model of the set. Messages from a module start with [<id>].
export function checkSet(set) {
  const ids = arr(set.root.model.modules).map((m) => m && m.id).filter(Boolean);
  const out = { errors: [...set.errors], warnings: [], hints: [], layouts: {} };
  const add = (prefix, r) => {
    out.errors.push(...r.errors.map((m) => prefix + m));
    out.warnings.push(...r.warnings.map((m) => prefix + m));
    out.hints.push(...(r.hints || []).map((m) => prefix + m));
  };
  for (const page of [set.root, ...set.modules]) {
    const prefix = page.id ? `[${page.id}] ` : "[overview] ";
    if (page.id && page.model.modules !== undefined) out.errors.push(`${prefix}a module can't have modules of its own; a guide has one level of modules`);
    const r = checkModel(page.model, { modules: ids, current: page.id });
    add(prefix, r);
    add(prefix, loadAnimations(page.model, dirname(page.path)));
    out.layouts[page.id || ""] = r.layout;
  }
  return out;
}

const href = (fromDir, toFile) => relative(fromDir, toFile).split(sep).join("/") || "index.html";

// The sidebar data that the page renders: links relative to the page itself,
// so the folder can move or be published as a whole.
export function navFor(set, page, pageFile) {
  const from = dirname(pageFile);
  const titles = new Map(set.modules.map((m) => [m.id, m.model.title]));
  return {
    current: page.id,
    root: { title: set.root.model.title, href: href(from, join(set.dir, "index.html")) },
    modules: arr(set.root.model.modules)
      .filter((m) => m && titles.has(m.id))
      .map((m) => ({ id: m.id, title: m.title || titles.get(m.id), summary: m.summary || "", href: href(from, join(set.dir, "modules", m.id, "index.html")) })),
  };
}

// The page file of each model: index.html beside it, so the relative links
// between the pages hold.
export function pagesOf(set) {
  return [
    { page: set.root, file: join(set.dir, "index.html") },
    ...set.modules.map((m) => ({ page: m, file: join(dirname(m.path), "index.html") })),
  ];
}
