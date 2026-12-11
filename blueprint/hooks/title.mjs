// Builds the session title for a /blueprint:unfold prompt:
// "Blueprint: <summary of the request>", for a /blueprint:preview prompt:
// "Blueprint preview: <summary> vs <change>", and for a /blueprint:reconstruct
// prompt: "Blueprint reconstruct: <summary>", and for a /blueprint:research
// prompt: "Blueprint research: <summary>". The summary is the request without
// the design document, the flags and filler words, cut to a whole word.

const COMMAND = /^\/blueprint:unfold(?=\s|$)/i;
const PREVIEW = /^\/blueprint:preview(?=\s|$)/i;
const RECONSTRUCT = /^\/blueprint:reconstruct(?=\s|$)/i;
const RESEARCH = /^\/blueprint:research(?=\s|$)/i;
const MAX = 60;

// "--against=https://…/pull/12" → "PR #12"; "#12" → "PR #12"; a sha → its first 7.
function changeLabel(request) {
  const m = /\s--against(?:=|\s+)(\S+)/i.exec(` ${request}`);
  if (!m) return "";
  const v = m[1];
  const pr = /^(?:#|pr:)?(\d+)$/i.exec(v) || /\/pull\/(\d+)/.exec(v);
  if (pr) return `PR #${pr[1]}`;
  if (/^[0-9a-f]{8,40}$/i.test(v)) return v.slice(0, 7);
  return v;
}

export function summarize(request, prefix = "Blueprint", max = MAX) {
  let s = ` ${String(request || "")} `;
  s = s.replace(/\s--(?:out|against|base|include|exclude|target|depth)(?:=|\s+)\S+/gi, " ");
  s = s.replace(/\shttps?:\/\/\S+/gi, " ");
  s = s.replace(/\s(?:~|\.{0,2})?\/?[\w.\-/]+\.(?:md|markdown|txt|pdf|docx?|html?|adoc|rst)\b/gi, " ");
  s = s.replace(/\s+/g, " ").trim();
  s = s.replace(/^(?:please\s+)?(?:explain|describe|diagram|show(?:\s+me)?|walk\s+me\s+through|reconstruct|reverse[-\s]engineer|research)\s+/i, "");
  s = s.replace(/^how\s+(?:does|do|is|are)\s+/i, "");
  s = s.replace(/^(?:the|a|an)\s+/i, "");
  s = s.replace(/[\s,;:.!?]+$/, "");
  if (!s) return prefix;
  if (s.length > max) {
    const cut = s.slice(0, max + 1);
    const space = cut.lastIndexOf(" ");
    s = (space > max / 2 ? cut.slice(0, space) : s.slice(0, max)).replace(/[\s,;:.]+$/, "") + "…";
  }
  return `${prefix}: ` + s.charAt(0).toUpperCase() + s.slice(1);
}

function previewTitle(request) {
  const change = changeLabel(request);
  const tail = change ? ` vs ${change}` : "";
  const t = summarize(request, "Blueprint preview", Math.max(12, MAX - "Blueprint preview: ".length - tail.length));
  return t === "Blueprint preview" ? (change ? `Blueprint preview: ${change}` : t) : t + tail;
}

// Returns the title for a prompt, or null when the prompt runs none of these commands.
export function titleFor(prompt) {
  const text = String(prompt || "").trim();
  const m = COMMAND.exec(text);
  if (m) return summarize(text.slice(m[0].length));
  const u = PREVIEW.exec(text);
  if (u) return previewTitle(text.slice(u[0].length));
  const r = RECONSTRUCT.exec(text);
  if (r) return summarize(text.slice(r[0].length), "Blueprint reconstruct", MAX - "Blueprint reconstruct: ".length);
  const q = RESEARCH.exec(text);
  return q ? summarize(text.slice(q[0].length), "Blueprint research", MAX - "Blueprint research: ".length) : null;
}
