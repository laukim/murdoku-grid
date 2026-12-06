/**
 * Hull for a ship that is more than a single row or column.
 * A filled rectangle whose short side is two cells is one capsule: semicircle
 * bows on the short ends. Wider-than-tall (and square) bow left and right;
 * taller bows top and bottom.
 * A thicker rectangle uses that same corner radius, so the outline is a
 * rounded rectangle and the border runs across every cell instead of cutting
 * inside the end columns as a full-short-side semicircle.
 * Any other connected shape keeps one outline and rounds convex outer corners.
 * Coordinates are absolute grid pixels, 24 per cell. Each cell draws the
 * part of that hull that falls inside it, so neighboring cells meet on the edge.
 */

const CELL = 24;
const INSET = 5.5;
const TIP = 2.5;
const CORNER_RADIUS = 12;
// Semicircle radius of a two-cell side. Thicker hulls keep this corner
// instead of growing a bow that never reaches the end cells.
const BOW_LIMIT = CELL - INSET;

function num(v) {
  const n = Math.round(v * 100) / 100;
  if (Object.is(n, -0)) return 0;
  return n;
}

function fmt(v) {
  return String(num(v));
}

function cellList(cells) {
  const list = [];
  for (const key of cells) {
    if (Array.isArray(key)) list.push(key);
    else {
      const [r, c] = String(key).split(",").map(Number);
      list.push([r, c]);
    }
  }
  return list;
}

function boundsOf(list) {
  let minR = Infinity;
  let maxR = -Infinity;
  let minC = Infinity;
  let maxC = -Infinity;
  const set = new Set();
  for (const [r, c] of list) {
    minR = Math.min(minR, r);
    maxR = Math.max(maxR, r);
    minC = Math.min(minC, c);
    maxC = Math.max(maxC, c);
    set.add(`${r},${c}`);
  }
  return {
    minR,
    maxR,
    minC,
    maxC,
    width: maxC - minC + 1,
    height: maxR - minR + 1,
    set,
  };
}

function clipSeg(x0, y0, x1, y1, minX, minY, maxX, maxY) {
  let t0 = 0;
  let t1 = 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const p = [-dx, dx, -dy, dy];
  const q = [x0 - minX, maxX - x0, y0 - minY, maxY - y0];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-9) {
      if (q[i] < -1e-6) return null;
    } else {
      const t = q[i] / p[i];
      if (p[i] < 0) {
        if (t > t1) return null;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return null;
        if (t < t1) t1 = t;
      }
    }
  }
  if (t1 - t0 < 1e-6) return null;
  return [
    [x0 + t0 * dx, y0 + t0 * dy],
    [x0 + t1 * dx, y0 + t1 * dy],
  ];
}

function neighborOwnsEdge(x1, y1, x2, y2, r, c, set) {
  const eps = 0.05;
  const maxX = (c + 1) * CELL;
  const maxY = (r + 1) * CELL;
  if (Math.abs(y1 - maxY) < eps && Math.abs(y2 - maxY) < eps && set.has(`${r + 1},${c}`)) return true;
  if (Math.abs(x1 - maxX) < eps && Math.abs(x2 - maxX) < eps && set.has(`${r},${c + 1}`)) return true;
  return false;
}

function clipPolyline(points, r, c, set) {
  // Shared edges grow a little so a stroke centered on the cell border still
  // meets its neighbor. The bow tip of a two-row hull sits on that border.
  const pad = 2;
  const minX = c * CELL - (set.has(`${r},${c - 1}`) ? pad : 0);
  const minY = r * CELL - (set.has(`${r - 1},${c}`) ? pad : 0);
  const maxX = (c + 1) * CELL + (set.has(`${r},${c + 1}`) ? pad : 0);
  const maxY = (r + 1) * CELL + (set.has(`${r + 1},${c}`) ? pad : 0);
  let d = "";
  let pen = null;
  const originX = c * CELL;
  const originY = r * CELL;
  const local = (x, y) => [x - originX, y - originY];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  for (let i = 1; i < points.length; i++) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    if (Math.hypot(x1 - x0, y1 - y0) < 0.04) continue;
    const clipped = clipSeg(x0, y0, x1, y1, minX, minY, maxX, maxY);
    if (!clipped) {
      pen = null;
      continue;
    }
    if (neighborOwnsEdge(clipped[0][0], clipped[0][1], clipped[1][0], clipped[1][1], r, c, set)) {
      pen = null;
      continue;
    }
    const a = local(clipped[0][0], clipped[0][1]);
    const b = local(clipped[1][0], clipped[1][1]);
    if (dist(a, b) < 0.04) continue;
    if (!pen || dist(pen, a) > 0.08) d += `M${fmt(a[0])} ${fmt(a[1])}`;
    d += `L${fmt(b[0])} ${fmt(b[1])}`;
    pen = b;
  }
  return d;
}

function arcPoints(cx, cy, radius, a0, a1, steps) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = a0 + (a1 - a0) * (i / steps);
    pts.push([cx + radius * Math.cos(t), cy + radius * Math.sin(t)]);
  }
  return pts;
}

function pushArc(pts, cx, cy, radius, a0, a1) {
  const steps = Math.max(12, Math.ceil(Math.abs(a1 - a0) / (Math.PI / 16)));
  const sampled = arcPoints(cx, cy, radius, a0, a1, steps);
  if (pts.length && Math.hypot(pts.at(-1)[0] - sampled[0][0], pts.at(-1)[1] - sampled[0][1]) < 0.05) {
    sampled.shift();
  }
  pts.push(...sampled);
}

function capsuleOutline(horizontal, radius, rail0, rail1, tip0, tip1, mid) {
  const dia0 = tip0 + radius;
  const dia1 = tip1 - radius;
  const pts = [];
  if (horizontal) {
    pts.push([dia0, rail0]);
    pts.push([dia1, rail0]);
    pushArc(pts, dia1, mid, radius, -Math.PI / 2, Math.PI / 2);
    pts.push([dia0, rail1]);
    pushArc(pts, dia0, mid, radius, Math.PI / 2, Math.PI * 3 / 2);
  } else {
    pts.push([rail0, dia0]);
    pts.push([rail0, dia1]);
    pushArc(pts, mid, dia1, radius, Math.PI, 0);
    pts.push([rail1, dia0]);
    pushArc(pts, mid, dia0, radius, 0, -Math.PI);
  }
  return pts;
}

function roundedOutline(horizontal, radius, rail0, rail1, tip0, tip1) {
  const along0 = tip0 + radius;
  const along1 = tip1 - radius;
  const cross0 = rail0 + radius;
  const cross1 = rail1 - radius;
  const pts = [];
  if (horizontal) {
    pts.push([along0, rail0]);
    pts.push([along1, rail0]);
    pushArc(pts, along1, cross0, radius, -Math.PI / 2, 0);
    pts.push([tip1, cross1]);
    pushArc(pts, along1, cross1, radius, 0, Math.PI / 2);
    pts.push([along0, rail1]);
    pushArc(pts, along0, cross1, radius, Math.PI / 2, Math.PI);
    pts.push([tip0, cross0]);
    pushArc(pts, along0, cross0, radius, Math.PI, Math.PI * 3 / 2);
  } else {
    pts.push([rail0, along0]);
    pts.push([rail0, along1]);
    pushArc(pts, cross0, along1, radius, Math.PI, Math.PI / 2);
    pts.push([cross1, tip1]);
    pushArc(pts, cross1, along1, radius, Math.PI / 2, 0);
    pts.push([rail1, along0]);
    pushArc(pts, cross1, along0, radius, 0, -Math.PI / 2);
    pts.push([cross0, tip0]);
    pushArc(pts, cross0, along0, radius, -Math.PI / 2, -Math.PI);
  }
  return pts;
}

function stadiumPieces(bounds) {
  const { minR, minC, width, height } = bounds;
  const horizontal = width >= height;
  const ox = minC * CELL;
  const oy = minR * CELL;
  const span = horizontal ? height : width;
  const along = horizontal ? width : height;
  const outer = span * CELL;
  const long = along * CELL;
  const fullRadius = (outer - INSET * 2) / 2;
  const radius = Math.min(fullRadius, BOW_LIMIT);
  const mid = (horizontal ? oy : ox) + outer / 2;
  const tip0 = (horizontal ? ox : oy) + TIP;
  const tip1 = (horizontal ? ox : oy) + long - TIP;
  const rail0 = (horizontal ? oy : ox) + INSET;
  const rail1 = (horizontal ? oy : ox) + outer - INSET;
  const pts = radius < fullRadius - 1e-6
    ? roundedOutline(horizontal, radius, rail0, rail1, tip0, tip1)
    : capsuleOutline(horizontal, radius, rail0, rail1, tip0, tip1, mid);
  pts.push(pts[0]);

  const scale = radius / 6.5;
  const nearTip = 2.3 * scale;
  const nearDia = 6.3 * scale;
  const gap = 2.5 * scale;
  const lines = [];
  const bow = (tip, toward) => {
    const a = tip + toward * nearTip;
    const b = tip + toward * nearDia;
    for (const delta of [-gap, 0, gap]) {
      if (horizontal) lines.push([a, mid + delta, b, mid + delta]);
      else lines.push([mid + delta, a, mid + delta, b]);
    }
  };
  if (horizontal) {
    bow(ox + TIP, 1);
    bow(ox + long - TIP, -1);
    const y0 = oy + INSET + 1.3;
    const y1 = oy + outer - INSET - 1.3;
    lines.push([ox + 22.5, y0, ox + 22.5, y1]);
  } else {
    bow(oy + TIP, 1);
    bow(oy + long - TIP, -1);
    const x0 = ox + INSET + 1.3;
    const x1 = ox + outer - INSET - 1.3;
    lines.push([x0, oy + 22.5, x1, oy + 22.5]);
  }
  return { outline: pts, lines };
}

function inward(dx, dy) {
  return [-dy, dx];
}

function traceLoops(set) {
  const outs = new Map();
  const add = (x1, y1, x2, y2) => {
    const key = `${x1},${y1}`;
    if (!outs.has(key)) outs.set(key, []);
    outs.get(key).push([x2, y2]);
  };
  for (const key of set) {
    const [r, c] = key.split(",").map(Number);
    if (!set.has(`${r - 1},${c}`)) add(c, r, c + 1, r);
    if (!set.has(`${r},${c + 1}`)) add(c + 1, r, c + 1, r + 1);
    if (!set.has(`${r + 1},${c}`)) add(c + 1, r + 1, c, r + 1);
    if (!set.has(`${r},${c - 1}`)) add(c, r + 1, c, r);
  }
  const loops = [];
  const unused = () => {
    for (const [key, ends] of outs) {
      if (ends.length) return key;
    }
    return null;
  };
  while (true) {
    const start = unused();
    if (!start) break;
    const [sx, sy] = start.split(",").map(Number);
    const loop = [[sx, sy]];
    let cx = sx;
    let cy = sy;
    let prevDx = 0;
    let prevDy = 0;
    let guard = 0;
    while (guard++ < 10000) {
      const ends = outs.get(`${cx},${cy}`);
      if (!ends || !ends.length) break;
      let pick = 0;
      if (ends.length > 1 && (prevDx || prevDy)) {
        let best = -Infinity;
        ends.forEach((end, index) => {
          const dx = end[0] - cx;
          const dy = end[1] - cy;
          const cross = prevDx * dy - prevDy * dx;
          const dot = prevDx * dx + prevDy * dy;
          const score = Math.atan2(cross, dot);
          if (score > best) {
            best = score;
            pick = index;
          }
        });
      }
      const next = ends.splice(pick, 1)[0];
      if (next[0] === sx && next[1] === sy) break;
      prevDx = next[0] - cx;
      prevDy = next[1] - cy;
      cx = next[0];
      cy = next[1];
      loop.push([cx, cy]);
    }
    if (loop.length >= 3) loops.push(loop);
  }
  return loops;
}

function dropColinear(loop) {
  if (loop.length < 3) return loop;
  const out = [];
  for (let i = 0; i < loop.length; i++) {
    const prev = loop[(i + loop.length - 1) % loop.length];
    const curr = loop[i];
    const next = loop[(i + 1) % loop.length];
    const dx1 = curr[0] - prev[0];
    const dy1 = curr[1] - prev[1];
    const dx2 = next[0] - curr[0];
    const dy2 = next[1] - curr[1];
    if (dx1 * dy2 - dy1 * dx2 === 0) continue;
    out.push(curr);
  }
  return out;
}

function offsetLoop(loop) {
  const pixel = loop.map(([x, y]) => [x * CELL, y * CELL]);
  const n = pixel.length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const prev = pixel[(i + n - 1) % n];
    const curr = pixel[i];
    const next = pixel[(i + 1) % n];
    let dxIn = curr[0] - prev[0];
    let dyIn = curr[1] - prev[1];
    let dxOut = next[0] - curr[0];
    let dyOut = next[1] - curr[1];
    const lenIn = Math.hypot(dxIn, dyIn) || 1;
    const lenOut = Math.hypot(dxOut, dyOut) || 1;
    dxIn /= lenIn;
    dyIn /= lenIn;
    dxOut /= lenOut;
    dyOut /= lenOut;
    const nin = inward(dxIn, dyIn);
    const nout = inward(dxOut, dyOut);
    out.push([
      curr[0] + INSET * nin[0] + INSET * nout[0],
      curr[1] + INSET * nin[1] + INSET * nout[1],
    ]);
  }
  return out;
}

function roundOutline(loop) {
  const n = loop.length;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const prev = loop[(i + n - 1) % n];
    const curr = loop[i];
    const next = loop[(i + 1) % n];
    let dxIn = curr[0] - prev[0];
    let dyIn = curr[1] - prev[1];
    let dxOut = next[0] - curr[0];
    let dyOut = next[1] - curr[1];
    const lenIn = Math.hypot(dxIn, dyIn);
    const lenOut = Math.hypot(dxOut, dyOut);
    dxIn /= lenIn || 1;
    dyIn /= lenIn || 1;
    dxOut /= lenOut || 1;
    dyOut /= lenOut || 1;
    const cross = dxIn * dyOut - dyIn * dxOut;
    const radius = Math.min(CORNER_RADIUS, lenIn / 2, lenOut / 2);
    if (cross <= 0.01 || radius < 1) {
      pts.push(curr);
      continue;
    }
    const start = [curr[0] - dxIn * radius, curr[1] - dyIn * radius];
    const end = [curr[0] + dxOut * radius, curr[1] + dyOut * radius];
    const normal = inward(dxIn, dyIn);
    const center = [start[0] + normal[0] * radius, start[1] + normal[1] * radius];
    const a0 = Math.atan2(start[1] - center[1], start[0] - center[0]);
    let a1 = Math.atan2(end[1] - center[1], end[0] - center[0]);
    if (a1 <= a0) a1 += Math.PI * 2;
    if (pts.length && Math.hypot(pts.at(-1)[0] - start[0], pts.at(-1)[1] - start[1]) > 0.05) {
      pts.push(start);
    }
    pushArc(pts, center[0], center[1], radius, a0, a1);
  }
  if (pts.length) pts.push(pts[0]);
  return pts;
}

function irregularPieces(set) {
  const outlines = [];
  for (const loop of traceLoops(set)) {
    const simple = dropColinear(loop);
    if (simple.length < 3) continue;
    outlines.push(roundOutline(offsetLoop(simple)));
  }
  return { outline: outlines.flat(), lines: [], loops: outlines };
}

function piecesToSvg(pieces, r, c, set) {
  const chunks = [];
  const outlines = pieces.loops || [pieces.outline];
  for (const outline of outlines) {
    if (!outline || outline.length < 2) continue;
    const d = clipPolyline(outline, r, c, set);
    if (d) chunks.push(`<path d="${d}"/>`);
  }
  for (const [x0, y0, x1, y1] of pieces.lines) {
    const d = clipPolyline([[x0, y0], [x1, y1]], r, c, set);
    if (d) chunks.push(`<path d="${d}"/>`);
  }
  return `<svg viewBox="0 0 24 24" overflow="visible">${chunks.join("")}</svg>`;
}

export function shipHullMarkup(cells, r, c) {
  const list = cellList(cells);
  if (!list.length) return `<svg viewBox="0 0 24 24"></svg>`;
  const bounds = boundsOf(list);
  const rectangular = bounds.set.size === bounds.width * bounds.height && bounds.width >= 2 && bounds.height >= 2;
  const pieces = rectangular ? stadiumPieces(bounds) : irregularPieces(bounds.set);
  return piecesToSvg(pieces, r, c, bounds.set);
}
