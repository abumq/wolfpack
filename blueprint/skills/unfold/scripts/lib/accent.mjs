// The page's accent colour: one of a fixed set, each tuned for the light and
// the dark theme. Every accent and its soft tint keep text at WCAG AA (4.5:1)
// on the page backgrounds and on each other. unfold, preview and reconstruct
// all use it; research builds through unfold.

export const DEFAULT_ACCENT = "green";
export const ACCENTS = {
  green: { light: ["#0E6E68", "#D6EEEB"], dark: ["#40BFB3", "#163632"] },
  blue: { light: ["#2459B8", "#DCE6F8"], dark: ["#7FA8F5", "#18273F"] },
  purple: { light: ["#6D41B8", "#E9E1F7"], dark: ["#B79AF2", "#2A2142"] },
  red: { light: ["#B3261E", "#F9E0DD"], dark: ["#F48A80", "#3B1D1B"] },
  pink: { light: ["#AD2E70", "#F8DEEC"], dark: ["#F190C2", "#3A1B2D"] },
  orange: { light: ["#A84B0C", "#FBE6D6"], dark: ["#F4A062", "#3A2615"] },
  teal: { light: ["#0B6A85", "#D5EBF2"], dark: ["#4FBAD6", "#123240"] },
  indigo: { light: ["#4246B8", "#E2E3F8"], dark: ["#9BA2F5", "#22254A"] },
  gray: { light: ["#4F5967", "#E4E7EB"], dark: ["#AAB3C0", "#262D36"] },
};
export const ACCENT_NAMES = Object.keys(ACCENTS);

export const accentError = (name, where) => `${where} must be one of ${ACCENT_NAMES.join(", ")}, got "${name}"`;

// Reads --color <name> or --color=<name>. Returns { color, rest }: rest is args
// without the flag, so a build's own argument parsing never sees it.
//
// `npm run <script> x --color=pink` (no `--` before the flags) takes --color as
// npm's own setting and passes only "pink" on. So under npm, a bare accent name
// among the arguments is the colour.
export function parseColorArg(args, env = process.env) {
  const rest = [];
  let color;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--color") color = args[++i] ?? "";
    else if (a.startsWith("--color=")) color = a.slice("--color=".length);
    else rest.push(a);
  }
  if (color === undefined && env.npm_lifecycle_event) {
    const at = rest.findIndex((a) => ACCENTS[a]);
    if (at >= 0) color = rest.splice(at, 1)[0];
  }
  if (color !== undefined && !ACCENTS[color]) throw new Error(accentError(color, "--color"));
  return { color, rest };
}

// The --color flag wins over the colour saved with the source, then the default.
export const pickAccent = (flag, saved) => flag || (ACCENTS[saved] ? saved : DEFAULT_ACCENT);

// A <style> that sets --accent and --accent-soft. It goes after the template's
// own styles and repeats their theme selectors, so it wins in both themes.
export function accentStyle(name) {
  const a = ACCENTS[name] || ACCENTS[DEFAULT_ACCENT];
  const vars = ([accent, soft]) => `--accent:${accent};--accent-soft:${soft}`;
  return [
    `<style id="bp-accent" data-accent="${name}">`,
    `:root{${vars(a.light)}}`,
    `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${vars(a.dark)}}}`,
    `:root[data-theme="dark"]{${vars(a.dark)}}`,
    `</style>`,
  ].join("\n");
}

export function withAccent(html, name) {
  if (!html.includes("</head>")) throw new Error("the page template has no </head> for the accent style");
  return html.replace("</head>", () => `${accentStyle(name)}\n</head>`);
}
