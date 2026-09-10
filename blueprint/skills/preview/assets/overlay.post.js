// Runs after unfold's page script: adds the Current / After / After + marks
// control to the header and, in the marked view, marks new, changed and
// removed parts by their data-id, data-table and data-edge attributes.
(function () {
  "use strict";
  var meta = JSON.parse(document.getElementById("bp-preview-meta").textContent);
  var root = document.documentElement;
  var view = root.getAttribute("data-bp-view") || "current";
  var NS = "http://www.w3.org/2000/svg";

  /* ---------- view control ---------- */
  var LABELS = { current: "Current", after: "After", marked: "After + marks" };
  var TITLES = {
    current: "The system as it is on " + (meta.base || "the base branch"),
    after: "The system once the change is merged",
    marked: "The system once the change is merged, with new, changed and removed parts marked",
  };
  var box = document.createElement("span");
  box.className = "bp-views";
  var seg = document.createElement("div");
  seg.className = "seg";
  seg.setAttribute("role", "group");
  seg.setAttribute("aria-label", "Compare with the change");
  ["current", "after", "marked"].forEach(function (v) {
    var b = document.createElement("button");
    b.type = "button";
    b.textContent = LABELS[v];
    b.title = TITLES[v];
    b.dataset.view = v;
    b.setAttribute("aria-pressed", v === view ? "true" : "false");
    if (meta.same) b.disabled = true;
    b.onclick = function () { go(v); };
    seg.appendChild(b);
  });
  box.appendChild(seg);
  if (meta.same) {
    box.classList.add("same");
    box.title = meta.sameText || "No difference: the change doesn't affect this system.";
  }
  if (meta.change && meta.change.label) {
    var ref = document.createElement(meta.change.url ? "a" : "span");
    ref.className = "bp-ref";
    ref.textContent = meta.change.label;
    if (meta.change.url) { ref.href = meta.change.url; ref.target = "_blank"; ref.rel = "noopener"; }
    if (meta.change.title) ref.title = meta.change.title;
    box.insertBefore(ref, seg);
  }
  // Under the subtitle, on the left, so the header's own controls keep their place.
  var sub = document.getElementById("subtitle");
  if (sub && sub.parentNode) sub.parentNode.insertBefore(box, sub.nextSibling);
  else document.querySelector("header").appendChild(box);

  function go(v) {
    if (v === view) return;
    var u = new URL(location.href);
    if (v === "current") u.searchParams.delete("view"); else u.searchParams.set("view", v);
    var t = root.getAttribute("data-theme");
    if (t) u.searchParams.set("theme", t); else u.searchParams.delete("theme");
    location.href = u.toString();
  }
  document.addEventListener("keydown", function (ev) {
    if (meta.same || ev.metaKey || ev.ctrlKey || ev.altKey) return;
    if (ev.target.matches && ev.target.matches("input,select,textarea")) return;
    if (ev.key === "c" || ev.key === "C") go(view === "current" ? "marked" : "current");
  });

  if (view !== "marked") return;

  /* ---------- marks ---------- */
  var M = meta.marks;
  var KINDS = ["added", "changed", "removed"];
  var PILL = { added: "NEW", changed: "CHANGED", removed: "REMOVED" };
  function kindOf(sec, id) {
    for (var i = 0; i < KINDS.length; i++) if (M[sec][KINDS[i]].indexOf(id) >= 0) return KINDS[i];
    return null;
  }
  function el(tag, attrs, parent, before) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.insertBefore(e, before || null);
    return e;
  }
  function halo(g, shape, kind) {
    if (!shape || g.querySelector(".bp-halo")) return;
    var h = shape.cloneNode(false);
    h.removeAttribute("marker-end"); h.removeAttribute("marker-start");
    h.setAttribute("class", "bp-halo bp-" + kind);
    g.insertBefore(h, g.firstChild);
  }
  function pill(g, kind, x, y) {
    if (g.querySelector(":scope > .bp-pill")) return;
    var label = PILL[kind], w = label.length * 6.4 + 14;
    var p = el("g", { "class": "bp-pill bp-" + kind }, g);
    el("rect", { x: x, y: y - 9, width: w, height: 17, rx: 8 }, p);
    var t = el("text", { x: x + 7, y: y + 3.5 }, p);
    t.textContent = label;
  }

  var svg = document.getElementById("diagram");
  svg.querySelectorAll(".node[data-id]").forEach(function (g) {
    var k = kindOf("nodes", g.getAttribute("data-id"));
    if (!k) return;
    g.classList.add("bp-mark", "bp-" + k);
    var shape = g.querySelector(":scope > .box");
    halo(g, shape, k);
    var b = shape.getBBox();
    pill(g, k, b.x + 6, b.y);
  });
  svg.querySelectorAll(".tbl[data-node][data-table]").forEach(function (g) {
    var key = g.getAttribute("data-node") + "." + g.getAttribute("data-table");
    if (M.nodes.added.indexOf(g.getAttribute("data-node")) >= 0 || M.nodes.removed.indexOf(g.getAttribute("data-node")) >= 0) return;
    var k = kindOf("tables", key);
    if (!k) return;
    g.classList.add("bp-mark", "bp-" + k);
    halo(g, g.querySelector("rect"), k);
  });
  svg.querySelectorAll(".edge[data-id]").forEach(function (g) {
    var k = kindOf("edges", g.getAttribute("data-id"));
    if (!k) return;
    g.classList.add("bp-mark", "bp-" + k);
    halo(g, g.querySelector(".ln"), k);
  });

  // Flow tabs follow the page's order: the overview, then each flow with steps.
  var tabs = document.getElementById("flowTabs");
  if (tabs) {
    meta.flowOrder.forEach(function (id, i) {
      var k = id && kindOf("flows", id);
      var b = tabs.children[i];
      if (!k || !b) return;
      b.classList.add("bp-tab", "bp-" + k);
      b.title = (b.title ? b.title + " · " : "") + { added: "New flow", changed: "Changed flow", removed: "Removed flow" }[k];
    });
  }

  // The sequence view is redrawn on every step, so mark it each time.
  var seq = document.getElementById("seq");
  function markSeq() {
    seq.querySelectorAll(".sq-msg[data-edge]:not(.bp-done)").forEach(function (g) {
      g.classList.add("bp-done");
      var k = kindOf("edges", g.getAttribute("data-edge"));
      if (!k) return;
      g.classList.add("bp-mark", "bp-" + k);
      halo(g, g.querySelector(".ln"), k);
    });
    seq.querySelectorAll(".sq-head[data-node]:not(.bp-done)").forEach(function (g) {
      g.classList.add("bp-done");
      var k = kindOf("nodes", g.getAttribute("data-node"));
      if (!k) return;
      g.classList.add("bp-mark", "bp-" + k);
      halo(g, g.querySelector("rect"), k);
    });
  }
  if (seq) { markSeq(); new MutationObserver(markSeq).observe(seq, { childList: true, subtree: true }); }

  var legend = document.createElement("span");
  legend.className = "bp-legend";
  legend.innerHTML = KINDS.map(function (k) { return '<span class="bp-chip bp-' + k + '">' + { added: "New", changed: "Changed", removed: "Removed" }[k] + "</span>"; }).join("");
  box.appendChild(legend);
})();
