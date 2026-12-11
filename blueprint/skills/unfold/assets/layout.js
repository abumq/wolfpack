/*
 * blueprint layout engine.
 *
 * Places nodes on a grid and routes edges as orthogonal lines through the
 * gutters between grid cells. The HTML renderer and the Node validator both
 * run this file, so the warnings the validator prints match what renders.
 *
 * Exposes globalThis.BlueprintLayout = { compute, parseEnd, pointAt, DEFAULTS }.
 */
(function (root) {
  "use strict";

  var DEFAULTS = {
    cellW: 200,
    cellH: 88,
    gapX: 88,
    gapY: 56,
    pad: 48,
    laneGap: 7,
    cornerRadius: 6,
  };
  var STORE_HEADER = 52;
  var TABLE_ROW = 26;
  var TABLE_PAD = 10;
  var CHAR_TITLE = 7.4;
  var CHAR_LABEL = 6.1;
  var LABEL_H = 13;
  var EPS = 0.01;

  function int(v, d) {
    return typeof v === "number" && isFinite(v) ? Math.floor(v) : d === undefined ? 0 : d;
  }

  function parseEnd(s) {
    var str = String(s || "");
    var i = str.indexOf(".");
    return i < 0 ? { node: str, table: null } : { node: str.slice(0, i), table: str.slice(i + 1) };
  }

  function span(o) {
    return {
      c: Math.max(0, int(o.col)),
      r: Math.max(0, int(o.row)),
      cs: Math.max(1, int(o.colSpan, 1)),
      rs: Math.max(1, int(o.rowSpan, 1)),
    };
  }

  function dist(a, b) {
    return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
  }

  function f(n) {
    return Math.round(n * 10) / 10;
  }

  function simplify(pts) {
    var o = [];
    pts.forEach(function (p) {
      var l = o[o.length - 1];
      if (l && Math.abs(l[0] - p[0]) < EPS && Math.abs(l[1] - p[1]) < EPS) return;
      o.push([p[0], p[1]]);
    });
    var changed = true;
    while (changed) {
      changed = false;
      for (var i = 1; i < o.length - 1; i++) {
        var a = o[i - 1], b = o[i], c = o[i + 1];
        var vx = Math.abs(a[0] - b[0]) < EPS && Math.abs(b[0] - c[0]) < EPS;
        var hy = Math.abs(a[1] - b[1]) < EPS && Math.abs(b[1] - c[1]) < EPS;
        if (vx || hy) {
          o.splice(i, 1);
          changed = true;
          break;
        }
      }
    }
    return o;
  }

  function segHitsRect(p, q, r, inflate) {
    var x1 = Math.min(p[0], q[0]), x2 = Math.max(p[0], q[0]);
    var y1 = Math.min(p[1], q[1]), y2 = Math.max(p[1], q[1]);
    return x2 > r.x - inflate && x1 < r.x + r.w + inflate && y2 > r.y - inflate && y1 < r.y + r.h + inflate;
  }

  function boxesOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function pointAt(pts, frac) {
    var total = 0, i;
    for (i = 0; i < pts.length - 1; i++) total += dist(pts[i], pts[i + 1]);
    var want = total * Math.max(0, Math.min(1, frac));
    for (i = 0; i < pts.length - 1; i++) {
      var d = dist(pts[i], pts[i + 1]);
      if (want <= d || i === pts.length - 2) {
        var t = d ? want / d : 0;
        return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t];
      }
      want -= d;
    }
    return pts[0];
  }

  function pathD(pts, rad) {
    var d = "M" + f(pts[0][0]) + " " + f(pts[0][1]);
    for (var i = 1; i < pts.length - 1; i++) {
      var p = pts[i - 1], c = pts[i], n = pts[i + 1];
      var r = Math.min(rad, dist(p, c) / 2, dist(c, n) / 2);
      var a = toward(c, p, r), b = toward(c, n, r);
      d += " L" + f(a[0]) + " " + f(a[1]) + " Q" + f(c[0]) + " " + f(c[1]) + " " + f(b[0]) + " " + f(b[1]);
    }
    var l = pts[pts.length - 1];
    return d + " L" + f(l[0]) + " " + f(l[1]);
  }

  function toward(from, to, r) {
    var d = dist(from, to);
    if (!d) return [from[0], from[1]];
    return [from[0] + ((to[0] - from[0]) / d) * r, from[1] + ((to[1] - from[1]) / d) * r];
  }

  // Tries spots along every segment and keeps the one that covers the fewest
  // nodes and earlier labels, preferring horizontal runs near the middle.
  function placeLabel(pts, w, rects, placed) {
    var total = 0, i;
    for (i = 0; i < pts.length - 1; i++) total += dist(pts[i], pts[i + 1]);
    var best = null, run = 0;
    for (i = 0; i < pts.length - 1; i++) {
      var p = pts[i], q = pts[i + 1], d = dist(p, q);
      var horiz = Math.abs(p[1] - q[1]) < EPS;
      [0.5, 0.3, 0.7, 0.15, 0.85].forEach(function (t) {
        var cx = p[0] + (q[0] - p[0]) * t, cy = p[1] + (q[1] - p[1]) * t;
        var spots = horiz ? [[cx, cy - 5], [cx, cy + 13]] : [[cx, cy + 3.5]];
        spots.forEach(function (s) {
          var box = { x: s[0] - w / 2, y: s[1] - 10, w: w, h: LABEL_H };
          var sc = 0;
          rects.forEach(function (o) { if (boxesOverlap(box, o.r)) sc += 1000; });
          placed.forEach(function (lb) { if (boxesOverlap(box, lb.box)) sc += 800; });
          if (!horiz) sc += 40;
          if (horiz && d < w + 8) sc += 60;
          sc += Math.abs((run + d * t) / (total || 1) - 0.5) * 60;
          if (!best || sc < best.sc) best = { sc: sc, x: s[0], y: s[1] };
        });
      });
      run += d;
    }
    return [best.x, best.y];
  }

  function compute(blueprint) {
    var L = Object.assign({}, DEFAULTS, (blueprint && blueprint.layout) || {});
    var warnings = [];
    var nodesIn = (blueprint && blueprint.nodes) || [];
    var zonesIn = (blueprint && blueprint.zones) || [];
    var cols = 1, rows = 1;
    nodesIn.concat(zonesIn).forEach(function (o) {
      var s = span(o);
      cols = Math.max(cols, s.c + s.cs);
      rows = Math.max(rows, s.r + s.rs);
    });
    var sx = L.cellW + L.gapX, sy = L.cellH + L.gapY;
    function X(c) { return L.pad + c * sx; }
    function Y(r) { return L.pad + r * sy; }
    function GX(g) { return X(g) - L.gapX / 2; }
    function GY(g) { return Y(g) - L.gapY / 2; }

    var out = {
      width: L.pad * 2 + cols * sx - L.gapX,
      height: L.pad * 2 + rows * sy - L.gapY,
      cols: cols,
      rows: rows,
      nodes: {},
      zones: [],
      edges: {},
      warnings: warnings,
      config: L,
    };

    nodesIn.forEach(function (n) {
      if (!n || !n.id) return;
      var s = span(n);
      var r = {
        x: X(s.c), y: Y(s.r),
        w: s.cs * L.cellW + (s.cs - 1) * L.gapX,
        h: s.rs * L.cellH + (s.rs - 1) * L.gapY,
        col: s.c, row: s.r, colSpan: s.cs, rowSpan: s.rs,
        tables: {},
      };
      var tables = n.tables || [];
      tables.forEach(function (t, i) {
        r.tables[t.id] = { x: r.x + TABLE_PAD, y: r.y + STORE_HEADER + i * TABLE_ROW, w: r.w - 2 * TABLE_PAD, h: TABLE_ROW - 4 };
      });
      var need = STORE_HEADER + tables.length * TABLE_ROW + 4;
      if (tables.length && need > r.h) {
        warnings.push('node "' + n.id + '": ' + tables.length + " tables need " + need + "px but the box is " + r.h + "px tall; raise rowSpan");
      }
      var maxTitle = Math.floor((r.w - 24) / CHAR_TITLE);
      if (n.title && n.title.length > maxTitle) {
        warnings.push('node "' + n.id + '": title has ' + n.title.length + " chars and about " + maxTitle + " fit; it will be cut. Shorten it or raise colSpan");
      }
      out.nodes[n.id] = r;
    });

    zonesIn.forEach(function (z) {
      var s = span(z);
      out.zones.push({
        id: z.id, label: z.label || "", style: z.style || "solid",
        x: X(s.c) - 14, y: Y(s.r) - 30,
        w: s.cs * L.cellW + (s.cs - 1) * L.gapX + 28,
        h: s.rs * L.cellH + (s.rs - 1) * L.gapY + 44,
      });
    });

    var rects = Object.keys(out.nodes).map(function (id) { return { id: id, r: out.nodes[id] }; });

    function endInfo(end) {
      var p = parseEnd(end);
      var r = out.nodes[p.node];
      if (!r) return null;
      if (p.table && !r.tables[p.table]) return null;
      return { id: p.node, r: r, t: p.table ? r.tables[p.table] : null };
    }

    function center(info) {
      if (info.t) return [info.t.x + info.t.w / 2, info.t.y + info.t.h / 2];
      return [info.r.x + info.r.w / 2, info.r.y + info.r.h / 2];
    }

    function anchor(info, side, t) {
      var r = info.r;
      if (info.t) {
        var y = info.t.y + info.t.h / 2;
        return side === "l" ? [info.t.x, y] : [info.t.x + info.t.w, y];
      }
      if (side === "l") return [r.x, r.y + r.h * t];
      if (side === "r") return [r.x + r.w, r.y + r.h * t];
      if (side === "t") return [r.x + r.w * t, r.y];
      return [r.x + r.w * t, r.y + r.h];
    }

    function channel(info, side) {
      var r = info.r;
      if (side === "l") return { v: true, c: GX(r.col) };
      if (side === "r") return { v: true, c: GX(r.col + r.colSpan) };
      if (side === "t") return { v: false, c: GY(r.row) };
      return { v: false, c: GY(r.row + r.rowSpan) };
    }

    function candidates(A, B, sA, sB, P, Q) {
      var ca = channel(A, sA), cb = channel(B, sB), list = [], a = ca.c, b = cb.c, g, ms;
      if (ca.v && cb.v) {
        if (Math.abs(a - b) < EPS) list.push([P, [a, P[1]], [a, Q[1]], Q]);
        else {
          ms = [P[1], Q[1]];
          for (g = 0; g <= out.rows; g++) ms.push(GY(g));
          ms.forEach(function (m) { list.push([P, [a, P[1]], [a, m], [b, m], [b, Q[1]], Q]); });
        }
      } else if (!ca.v && !cb.v) {
        if (Math.abs(a - b) < EPS) list.push([P, [P[0], a], [Q[0], a], Q]);
        else {
          ms = [P[0], Q[0]];
          for (g = 0; g <= out.cols; g++) ms.push(GX(g));
          ms.forEach(function (m) { list.push([P, [P[0], a], [m, a], [m, b], [Q[0], b], Q]); });
        }
      } else if (ca.v) {
        list.push([P, [a, P[1]], [a, b], [Q[0], b], Q]);
      } else {
        list.push([P, [P[0], a], [b, a], [b, Q[1]], Q]);
      }
      return list;
    }

    function crossings(pts, A, B) {
      var hit = [];
      for (var i = 0; i < pts.length - 1; i++) {
        for (var k = 0; k < rects.length; k++) {
          var o = rects[k];
          var own = o.id === A.id || o.id === B.id;
          if (own && ((i === 0 && A.t) || (i === pts.length - 2 && B.t))) continue;
          if (segHitsRect(pts[i], pts[i + 1], o.r, own ? -1 : 6)) hit.push(o.id);
        }
      }
      return hit;
    }

    function score(pts, A, B) {
      var len = 0;
      for (var i = 0; i < pts.length - 1; i++) len += dist(pts[i], pts[i + 1]);
      return len + (pts.length - 2) * 28 + crossings(pts, A, B).length * 5000;
    }

    function route(A, B, opt) {
      var best = null;
      var sidesA = opt.sA ? [opt.sA] : A.t ? ["l", "r"] : ["l", "r", "t", "b"];
      var sidesB = opt.sB ? [opt.sB] : B.t ? ["l", "r"] : ["l", "r", "t", "b"];
      sidesA.forEach(function (sA) {
        sidesB.forEach(function (sB) {
          var P = anchor(A, sA, opt.tA === undefined ? 0.5 : opt.tA);
          var Q = anchor(B, sB, opt.tB === undefined ? 0.5 : opt.tB);
          candidates(A, B, sA, sB, P, Q).forEach(function (c) {
            var pts = simplify(c);
            if (pts.length < 2) return;
            var s = score(pts, A, B);
            if (!best || s < best.s) best = { s: s, pts: pts, sA: sA, sB: sB };
          });
        });
      });
      return best;
    }

    function sideOf(info, s) {
      if (!s) return undefined;
      var v = String(s).charAt(0).toLowerCase();
      if (info.t && v !== "l" && v !== "r") return undefined;
      return "lrtb".indexOf(v) >= 0 ? v : undefined;
    }

    var routed = [];
    ((blueprint && blueprint.edges) || []).forEach(function (e) {
      if (!e || !e.id) return;
      var A = endInfo(e.from), B = endInfo(e.to);
      if (!A || !B || A.id === B.id) return;
      var opt = { sA: sideOf(A, e.fromSide), sB: sideOf(B, e.toSide) };
      var R = route(A, B, opt);
      if (R) routed.push({ e: e, A: A, B: B, sA: R.sA, sB: R.sB, pts: R.pts, tA: 0.5, tB: 0.5 });
    });

    // Spread the ends that share a side of a node so arrows do not stack.
    var groups = {};
    routed.forEach(function (R, i) {
      if (!R.A.t) (groups[R.A.id + ":" + R.sA] = groups[R.A.id + ":" + R.sA] || []).push({ i: i, end: "A" });
      if (!R.B.t) (groups[R.B.id + ":" + R.sB] = groups[R.B.id + ":" + R.sB] || []).push({ i: i, end: "B" });
    });
    Object.keys(groups).forEach(function (k) {
      var side = k.split(":")[1];
      var axis = side === "l" || side === "r" ? 1 : 0;
      var g = groups[k];
      g.sort(function (a, b) {
        var ra = routed[a.i], rb = routed[b.i];
        var oa = center(a.end === "A" ? ra.B : ra.A)[axis], ob = center(b.end === "A" ? rb.B : rb.A)[axis];
        return oa - ob || a.i - b.i;
      });
      g.forEach(function (m, idx) {
        var t = (idx + 1) / (g.length + 1);
        if (m.end === "A") routed[m.i].tA = t; else routed[m.i].tB = t;
      });
    });
    routed.forEach(function (R) {
      var again = route(R.A, R.B, { sA: R.sA, sB: R.sB, tA: R.tA, tB: R.tB });
      if (again) R.pts = again.pts;
    });

    // Give edges that share a gutter their own lane.
    var gxs = [], gys = [], g;
    for (g = 0; g <= cols; g++) gxs.push(GX(g));
    for (g = 0; g <= rows; g++) gys.push(GY(g));
    function onLine(v, list) {
      for (var i = 0; i < list.length; i++) if (Math.abs(v - list[i]) < EPS) return i;
      return -1;
    }
    var lanes = {};
    routed.forEach(function (R, ri) {
      for (var s = 1; s <= R.pts.length - 3; s++) {
        var p = R.pts[s], q = R.pts[s + 1], key = null;
        if (Math.abs(p[0] - q[0]) < EPS && onLine(p[0], gxs) >= 0) key = "v" + onLine(p[0], gxs);
        else if (Math.abs(p[1] - q[1]) < EPS && onLine(p[1], gys) >= 0) key = "h" + onLine(p[1], gys);
        if (!key) continue;
        lanes[key] = lanes[key] || [];
        if (!lanes[key].some(function (u) { return u.ri === ri; })) lanes[key].push({ ri: ri, s: s });
      }
    });
    Object.keys(lanes).forEach(function (key) {
      var list = lanes[key];
      if (list.length < 2) return;
      var vertical = key.charAt(0) === "v";
      var maxSpread = (vertical ? L.gapX : L.gapY) - 16;
      var step = Math.min(L.laneGap, maxSpread / (list.length - 1));
      list.forEach(function (u, idx) {
        var off = (idx - (list.length - 1) / 2) * step;
        var pts = routed[u.ri].pts;
        var c = vertical ? 0 : 1;
        pts[u.s][c] += off;
        pts[u.s + 1][c] += off;
      });
    });

    var labelBoxes = [];
    routed.forEach(function (R) {
      var e = R.e;
      var hit = crossings(R.pts, R.A, R.B).filter(function (id) { return id !== R.A.id && id !== R.B.id; });
      if (hit.length) {
        warnings.push('edge "' + e.id + '" crosses node "' + hit[0] + '"; move a node, or set fromSide/toSide on the edge');
      }
      var label = null;
      if (e.label) {
        var w = String(e.label).length * CHAR_LABEL + 8, x, y;
        if (typeof e.labelAt === "number") {
          var pt = pointAt(R.pts, e.labelAt);
          x = pt[0]; y = pt[1] + 3.5;
        } else {
          var pick = placeLabel(R.pts, w, rects, labelBoxes);
          x = pick[0]; y = pick[1];
        }
        x += e.labelDx || 0;
        y += e.labelDy || 0;
        label = { x: x, y: y, w: w, box: { x: x - w / 2, y: y - 10, w: w, h: LABEL_H } };
        rects.forEach(function (o) {
          if (boxesOverlap(label.box, o.r)) warnings.push('edge "' + e.id + '": label overlaps node "' + o.id + '"; shorten it or set labelAt (0-1)');
        });
        labelBoxes.forEach(function (lb) {
          if (boxesOverlap(label.box, lb.box)) warnings.push('edge "' + e.id + '": label overlaps the label of edge "' + lb.id + '"; set labelAt (0-1) on one of them');
        });
        labelBoxes.push({ id: e.id, box: label.box });
      }
      out.edges[e.id] = { pts: R.pts, d: pathD(R.pts, L.cornerRadius), label: label, fromSide: R.sA, toSide: R.sB };
    });

    return out;
  }

  root.BlueprintLayout = { compute: compute, parseEnd: parseEnd, pointAt: pointAt, DEFAULTS: DEFAULTS };
})(typeof globalThis !== "undefined" ? globalThis : this);
