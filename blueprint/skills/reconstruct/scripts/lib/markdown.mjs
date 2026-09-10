// A small Markdown to HTML converter for the design documents, with no
// dependencies. It covers what the design format uses: front matter,
// headings, paragraphs, nested lists, task-free tables, fenced code (mermaid
// fences become <pre class="mermaid">), block quotes, rules, and inline code,
// bold, italics, strikethrough, links and autolinks, plus the evidence
// markers [inferred], [unknown] and [quirk].
//
// Raw HTML in the source is escaped, never passed through, and link targets
// are limited to http(s), mailto, and relative or fragment links.

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Splits "---\nkey: value\n---\n" off the top. Values are strings; a value in
// [a, b] form becomes a list.
export function frontMatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { meta: {}, body: text, offset: 0 };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_][\w-]*)\s*:\s*(.*)$/.exec(line);
    if (!kv) continue;
    let v = kv[2].trim().replace(/^(["'])(.*)\1$/, "$2");
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(",").map((x) => x.trim().replace(/^(["'])(.*)\1$/, "$2")).filter(Boolean);
    meta[kv[1]] = v;
  }
  return { meta, body: text.slice(m[0].length), offset: m[0].split("\n").length - 1 };
}

// GitHub's heading anchor: lower case, drop punctuation, spaces to hyphens.
export function slug(text) {
  return String(text)
    .replace(/<[^>]*>/g, "")
    .replace(/`/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

const FENCE = /^(\s{0,3})(`{3,}|~{3,})\s*([\w+-]*)[^\n]*$/;
const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const QUOTE = /^\s{0,3}>\s?/;
const LIST = /^(\s*)([-*+]|\d{1,9}[.)])(\s+|$)/;
const TABLE_SEP = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;
const indentOf = (l) => /^\s*/.exec(l)[0].replace(/\t/g, "    ").length;
const blank = (l) => !l.trim();

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  const cells = [];
  let cur = "";
  let code = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\" && s[i + 1] === "|") {
      cur += "|";
      i++;
    } else if (c === "`") {
      code = !code;
      cur += c;
    } else if (c === "|" && !code) {
      cells.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  cells.push(cur.trim());
  return cells;
}

const startsBlock = (l, next) =>
  FENCE.test(l) || HEADING.test(l) || HR.test(l) || QUOTE.test(l) || LIST.test(l) || (l.includes("|") && next !== undefined && TABLE_SEP.test(next) && next.includes("-"));

// Parses lines into a block tree.
export function parseBlocks(lines) {
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (blank(line)) {
      i++;
      continue;
    }
    let m;
    if ((m = FENCE.exec(line))) {
      const marker = m[2];
      const indent = m[1].length;
      const body = [];
      i++;
      while (i < lines.length && !new RegExp(`^\\s{0,3}${marker[0] === "`" ? "`" : "~"}{${marker.length},}\\s*$`).test(lines[i])) {
        body.push(lines[i].slice(Math.min(indent, indentOf(lines[i]))));
        i++;
      }
      i++;
      blocks.push({ type: "code", lang: m[3].toLowerCase(), text: body.join("\n") });
      continue;
    }
    if ((m = HEADING.exec(line))) {
      blocks.push({ type: "heading", level: m[1].length, text: m[2], line: i });
      i++;
      continue;
    }
    if (HR.test(line)) {
      blocks.push({ type: "hr" });
      i++;
      continue;
    }
    if (QUOTE.test(line)) {
      const body = [];
      while (i < lines.length && !blank(lines[i]) && (QUOTE.test(lines[i]) || body.length)) {
        body.push(lines[i].replace(QUOTE, ""));
        i++;
      }
      blocks.push({ type: "quote", children: parseBlocks(body) });
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      const head = splitRow(line);
      const align = splitRow(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? "center" : /-+:$/.test(c) ? "right" : null));
      const rows = [];
      i += 2;
      while (i < lines.length && !blank(lines[i]) && lines[i].includes("|")) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      blocks.push({ type: "table", head, align, rows });
      continue;
    }
    if ((m = LIST.exec(line))) {
      const r = parseList(lines, i);
      blocks.push(r.block);
      i = r.next;
      continue;
    }
    const para = [line];
    i++;
    while (i < lines.length && !blank(lines[i]) && !startsBlock(lines[i], lines[i + 1])) {
      para.push(lines[i]);
      i++;
    }
    blocks.push({ type: "para", text: para.map((l) => l.trim()).join("\n") });
  }
  return blocks;
}

function parseList(lines, start) {
  const first = LIST.exec(lines[start]);
  const base = indentOf(lines[start]);
  const ordered = /\d/.test(first[2]);
  const startNum = ordered ? parseInt(first[2], 10) : 1;
  const items = [];
  let loose = false;
  let i = start;
  while (i < lines.length) {
    const m = LIST.exec(lines[i]);
    if (!m || indentOf(lines[i]) !== base || /\d/.test(m[2]) !== ordered) break;
    const contentIndent = m[1].length + m[2].length + (m[3] ? Math.min(m[3].length, 4) : 1);
    const body = [lines[i].slice(m[0].length)];
    i++;
    let sawBlank = false;
    while (i < lines.length) {
      const l = lines[i];
      if (blank(l)) {
        // A blank line stays in the item only when indented content follows.
        let j = i;
        while (j < lines.length && blank(lines[j])) j++;
        if (j < lines.length && indentOf(lines[j]) >= contentIndent) {
          for (; i < j; i++) body.push("");
          sawBlank = true;
          continue;
        }
        break;
      }
      const ind = indentOf(l);
      if (ind >= contentIndent) body.push(l.slice(contentIndent));
      else if (LIST.test(l) && ind > base) body.push(l.slice(Math.min(ind, contentIndent)));
      else if (!sawBlank && !startsBlock(l, lines[i + 1]) && ind > base - 1 && !LIST.test(l)) body.push(l.trim());
      else break;
      i++;
    }
    if (sawBlank && body.slice(0, -1).some(blank)) loose = true;
    items.push(parseBlocks(body));
    // A blank line between two items makes the list loose.
    let j = i;
    while (j < lines.length && blank(lines[j])) j++;
    if (j < lines.length && j > i) {
      const n = LIST.exec(lines[j]);
      if (n && indentOf(lines[j]) === base && /\d/.test(n[2]) === ordered) {
        loose = true;
        i = j;
      }
    }
  }
  return { block: { type: "list", ordered, start: startNum, items, loose }, next: i };
}

const SAFE_URL = /^(https?:|mailto:|#|\.{0,2}\/|[\w.-]+(\/|\.md\b|#|$))/i;
const MARKERS = { inferred: "Inferred", unknown: "Unknown", quirk: "As-built quirk" };

// Renders inline Markdown. opts: { link(href) → href|null, code(text) → html|null }.
export function inline(text, opts = {}) {
  const slots = [];
  const keep = (html) => `\u0000${slots.push(html) - 1}\u0000`;
  let s = String(text);
  // Code spans first: nothing inside them is Markdown.
  s = s.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, __, code) => {
    const c = code.replace(/^ (.*) $/, "$1");
    return keep(opts.code?.(c) ?? `<code>${esc(c)}</code>`);
  });
  s = s.replace(/\\([\\`*_{}\[\]()#+\-.!|~<>])/g, (_, c) => keep(esc(c)));
  s = s.replace(/<(https?:\/\/[^\s<>]+)>/g, (_, u) => keep(`<a href="${esc(u)}">${esc(u)}</a>`));
  s = esc(s);
  s = s.replace(/\[(inferred|unknown|quirk)\]/gi, (_, k) => keep(`<span class="mark mark-${k.toLowerCase()}">${MARKERS[k.toLowerCase()]}</span>`));
  s = s.replace(/\[([^\]\n]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, (all, label, rawHref) => {
    const href = rawHref.replace(/&amp;/g, "&");
    const target = opts.link ? opts.link(href) : href;
    if (target == null || !SAFE_URL.test(target)) return label;
    const ext = /^https?:/i.test(target) ? ' rel="noopener noreferrer" target="_blank"' : "";
    return keep(`<a href="${esc(target)}"${ext}>`) + label + keep("</a>");
  });
  s = s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/__(?=\S)([\s\S]*?\S)__(?!\w)/g, "<strong>$1</strong>");
  s = s.replace(/(^|[^*\w])\*(?=\S)([^*\n]*?\S)\*(?!\*)/g, "$1<em>$2</em>");
  s = s.replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?!\w)/g, "$1<em>$2</em>");
  s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<del>$1</del>");
  s = s.replace(/ {2,}\n/g, "<br>\n");
  for (let n = 0; n < 3 && s.includes("\u0000"); n++) s = s.replace(/\u0000(\d+)\u0000/g, (_, k) => slots[+k]);
  return s;
}

// Renders blocks to HTML. opts: { idPrefix, ids (a Set shared per page),
// onHeading({level, text, id}), shiftHeadings, link, code }.
export function renderBlocks(blocks, opts = {}) {
  const ids = opts.ids || new Set();
  const out = [];
  for (const b of blocks) {
    switch (b.type) {
      case "heading": {
        const level = Math.min(6, b.level + (opts.shiftHeadings || 0));
        let id = (opts.idPrefix || "") + (slug(b.text) || "section");
        let n = 1;
        while (ids.has(id)) id = `${(opts.idPrefix || "") + (slug(b.text) || "section")}-${n++}`;
        ids.add(id);
        const html = inline(b.text, opts);
        opts.onHeading?.({ level: b.level, text: b.text, html, id });
        out.push(`<h${level} id="${esc(id)}">${html}</h${level}>`);
        break;
      }
      case "para":
        out.push(`<p>${inline(b.text, opts)}</p>`);
        break;
      case "hr":
        out.push("<hr>");
        break;
      case "quote":
        out.push(`<blockquote>${renderBlocks(b.children, { ...opts, onHeading: null })}</blockquote>`);
        break;
      case "code":
        if (b.lang === "mermaid") out.push(`<div class="diagram"><pre class="mermaid">${esc(b.text)}</pre></div>`);
        else out.push(`<div class="code"><pre><code${b.lang ? ` class="language-${esc(b.lang)}"` : ""}>${esc(b.text)}</code></pre></div>`);
        break;
      case "table": {
        const cell = (tag, c, k) => `<${tag}${b.align[k] ? ` style="text-align:${b.align[k]}"` : ""}>${inline(c, opts)}</${tag}>`;
        const head = `<tr>${b.head.map((c, k) => cell("th", c, k)).join("")}</tr>`;
        const rows = b.rows.map((r) => `<tr>${b.head.map((_, k) => cell("td", r[k] ?? "", k)).join("")}</tr>`).join("");
        out.push(`<div class="table-wrap"><table><thead>${head}</thead><tbody>${rows}</tbody></table></div>`);
        break;
      }
      case "list": {
        const tag = b.ordered ? "ol" : "ul";
        const start = b.ordered && b.start !== 1 ? ` start="${b.start}"` : "";
        const items = b.items.map((item) => {
          if (!b.loose && item.length && item[0].type === "para") {
            const [p, ...rest] = item;
            return `<li>${inline(p.text, opts)}${renderBlocks(rest, opts)}</li>`;
          }
          return `<li>${renderBlocks(item, opts)}</li>`;
        });
        out.push(`<${tag}${start}>${items.join("")}</${tag}>`);
        break;
      }
    }
  }
  return out.join("\n");
}

export function markdown(text, opts = {}) {
  return renderBlocks(parseBlocks(String(text).replace(/\r\n?/g, "\n").split("\n")), opts);
}
