// Pure-JS 2D Vector Polygon Boolean Engine (Union & Difference with evenodd holes)
const MapPolyBool = (() => {
  const EPS = 1e-3;
  const SNAP_EPS = 0.02;

  function ringArea(ring) {
    let a = 0;
    for (let i = 0, n = ring.length; i < n; i++) {
      const p = ring[i], q = ring[(i + 1) % n];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return a * 0.5;
  }

  function bboxOfRings(rings) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const r of rings) {
      for (const p of r) {
        if (p[0] < minX) minX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] > maxY) maxY = p[1];
      }
    }
    return { minX, minY, maxX, maxY };
  }

  function bboxesOverlap(a, b, pad = 2) {
    return a.minX <= b.maxX + pad && a.maxX >= b.minX - pad && a.minY <= b.maxY + pad && a.maxY >= b.minY - pad;
  }

  function pointInRing(px, py, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      if ((yi > py) !== (yj > py)) {
        const xInt = xi + ((py - yi) * (xj - xi)) / (yj - yi);
        if (px < xInt) inside = !inside;
      }
    }
    return inside;
  }

  function pointInMultiPoly(px, py, rings) {
    let inside = false;
    for (const r of rings) {
      if (r.length >= 3 && pointInRing(px, py, r)) inside = !inside;
    }
    return inside;
  }

  function cleanRing(ring) {
    if (!ring || ring.length < 3) return [];
    const dedup = [];
    for (const p of ring) {
      const prev = dedup[dedup.length - 1];
      if (!prev || Math.hypot(p[0] - prev[0], p[1] - prev[1]) > 0.05) {
        dedup.push([p[0], p[1]]);
      }
    }
    while (dedup.length > 1 && Math.hypot(dedup[0][0] - dedup[dedup.length - 1][0], dedup[0][1] - dedup[dedup.length - 1][1]) <= 0.05) {
      dedup.pop();
    }
    if (dedup.length < 3) return [];
    // Drop redundant collinear vertices
    const out = [];
    const n = dedup.length;
    for (let i = 0; i < n; i++) {
      const prev = dedup[(i - 1 + n) % n];
      const cur = dedup[i];
      const next = dedup[(i + 1) % n];
      const dx1 = cur[0] - prev[0], dy1 = cur[1] - prev[1];
      const dx2 = next[0] - cur[0], dy2 = next[1] - cur[1];
      const l1 = Math.hypot(dx1, dy1), l2 = Math.hypot(dx2, dy2);
      if (l1 < 1e-4 || l2 < 1e-4) continue;
      const sinT = Math.abs((dx1 * dy2 - dy1 * dx2) / (l1 * l2));
      const dot = (dx1 * dx2 + dy1 * dy2) / (l1 * l2);
      if (sinT < 1e-3 && dot > 0) continue;
      out.push(cur);
    }
    return out.length >= 3 && Math.abs(ringArea(out)) >= 1.0 ? out : [];
  }

  function segmentsFromRings(rings) {
    const segs = [];
    for (const r of rings) {
      if (!r || r.length < 3) continue;
      for (let i = 0; i < r.length; i++) {
        const a = r[i], b = r[(i + 1) % r.length];
        if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.05) {
          segs.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
        }
      }
    }
    return segs;
  }

  function segsTouchOrCross(s1, s2) {
    if (
      Math.max(s1.x1, s1.x2) < Math.min(s2.x1, s2.x2) - 0.1 ||
      Math.max(s2.x1, s2.x2) < Math.min(s1.x1, s1.x2) - 0.1 ||
      Math.max(s1.y1, s1.y2) < Math.min(s2.y1, s2.y2) - 0.1 ||
      Math.max(s2.y1, s2.y2) < Math.min(s1.y1, s1.y2) - 0.1
    ) return false;
    const dx1 = s1.x2 - s1.x1, dy1 = s1.y2 - s1.y1;
    const dx2 = s2.x2 - s2.x1, dy2 = s2.y2 - s2.y1;
    const cross = dx1 * dy2 - dy1 * dx2;
    if (Math.abs(cross) > 1e-7) {
      const t = ((s2.x1 - s1.x1) * dy2 - (s2.y1 - s1.y1) * dx2) / cross;
      const u = ((s2.x1 - s1.x1) * dy1 - (s2.y1 - s1.y1) * dx1) / cross;
      return t >= -1e-4 && t <= 1 + 1e-4 && u >= -1e-4 && u <= 1 + 1e-4;
    }
    const l1 = Math.hypot(dx1, dy1) || 1;
    const dist = Math.abs((s2.x1 - s1.x1) * dy1 - (s2.y1 - s1.y1) * dx1) / l1;
    if (dist > 0.1) return false;
    const t3 = ((s2.x1 - s1.x1) * dx1 + (s2.y1 - s1.y1) * dy1) / (l1 * l1);
    const t4 = ((s2.x2 - s1.x1) * dx1 + (s2.y2 - s1.y1) * dy1) / (l1 * l1);
    return Math.max(t3, t4) >= -1e-4 && Math.min(t3, t4) <= 1 + 1e-4;
  }

  function multiPolysTouchOrOverlap(ringsA, ringsB) {
    if (!ringsA.length || !ringsB.length) return false;
    if (!bboxesOverlap(bboxOfRings(ringsA), bboxOfRings(ringsB), 1.5)) return false;
    const sA = segmentsFromRings(ringsA);
    const sB = segmentsFromRings(ringsB);
    for (const a of sA) {
      for (const b of sB) {
        if (segsTouchOrCross(a, b)) return true;
      }
    }
    for (const r of ringsA) {
      if (r.length && pointInMultiPoly(r[0][0], r[0][1], ringsB)) return true;
    }
    for (const r of ringsB) {
      if (r.length && pointInMultiPoly(r[0][0], r[0][1], ringsA)) return true;
    }
    return false;
  }

  function polyBoolOp(ringsA, ringsB, op) {
    if (op === 'union') {
      if (!ringsA.length) return ringsB.map(r => r.map(p => [p[0], p[1]]));
      if (!ringsB.length) return ringsA.map(r => r.map(p => [p[0], p[1]]));
    } else if (op === 'diff') {
      if (!ringsA.length) return [];
      if (!ringsB.length) return ringsA.map(r => r.map(p => [p[0], p[1]]));
    }

    const segs = [...segmentsFromRings(ringsA), ...segmentsFromRings(ringsB)];
    const nSeg = segs.length;
    const splits = Array.from({ length: nSeg }, () => [0, 1]);

    for (let i = 0; i < nSeg; i++) {
      const a = segs[i];
      const minAx = Math.min(a.x1, a.x2) - 0.1, maxAx = Math.max(a.x1, a.x2) + 0.1;
      const minAy = Math.min(a.y1, a.y2) - 0.1, maxAy = Math.max(a.y1, a.y2) + 0.1;
      const dx1 = a.x2 - a.x1, dy1 = a.y2 - a.y1;
      const l1Sq = dx1 * dx1 + dy1 * dy1;
      const l1 = Math.sqrt(l1Sq) || 1;

      for (let j = i + 1; j < nSeg; j++) {
        const b = segs[j];
        if (
          Math.max(b.x1, b.x2) < minAx || Math.min(b.x1, b.x2) > maxAx ||
          Math.max(b.y1, b.y2) < minAy || Math.min(b.y1, b.y2) > maxAy
        ) continue;

        const dx2 = b.x2 - b.x1, dy2 = b.y2 - b.y1;
        const cross = dx1 * dy2 - dy1 * dx2;
        if (Math.abs(cross) > 1e-7) {
          const t = ((b.x1 - a.x1) * dy2 - (b.y1 - a.y1) * dx2) / cross;
          const u = ((b.x1 - a.x1) * dy1 - (b.y1 - a.y1) * dx1) / cross;
          if (t >= -1e-5 && t <= 1 + 1e-5 && u >= -1e-5 && u <= 1 + 1e-5) {
            const tc = Math.max(0, Math.min(1, t));
            const uc = Math.max(0, Math.min(1, u));
            if (tc > 1e-5 && tc < 1 - 1e-5) splits[i].push(tc);
            if (uc > 1e-5 && uc < 1 - 1e-5) splits[j].push(uc);
          }
        } else {
          const dist = Math.abs((b.x1 - a.x1) * dy1 - (b.y1 - a.y1) * dx1) / l1;
          if (dist <= 0.08) {
            const t3 = ((b.x1 - a.x1) * dx1 + (b.y1 - a.y1) * dy1) / l1Sq;
            const t4 = ((b.x2 - a.x1) * dx1 + (b.y2 - a.y1) * dy1) / l1Sq;
            if (t3 > 1e-5 && t3 < 1 - 1e-5) splits[i].push(t3);
            if (t4 > 1e-5 && t4 < 1 - 1e-5) splits[i].push(t4);
            const l2Sq = dx2 * dx2 + dy2 * dy2 || 1;
            const u1 = ((a.x1 - b.x1) * dx2 + (a.y1 - b.y1) * dy2) / l2Sq;
            const u2 = ((a.x2 - b.x1) * dx2 + (a.y2 - b.y1) * dy2) / l2Sq;
            if (u1 > 1e-5 && u1 < 1 - 1e-5) splits[j].push(u1);
            if (u2 > 1e-5 && u2 < 1 - 1e-5) splits[j].push(u2);
          }
        }
      }
    }

    // Canonical snapped vertex table
    const verts = [];
    function addVert(x, y) {
      for (let k = 0; k < verts.length; k++) {
        if (Math.abs(verts[k][0] - x) <= SNAP_EPS && Math.abs(verts[k][1] - y) <= SNAP_EPS) {
          return k;
        }
      }
      verts.push([x, y]);
      return verts.length - 1;
    }

    const uniqueUndir = new Map();
    for (let i = 0; i < nSeg; i++) {
      const s = segs[i];
      const ts = splits[i].sort((p, q) => p - q);
      const cleanTs = [ts[0]];
      for (let k = 1; k < ts.length; k++) {
        if (ts[k] - cleanTs[cleanTs.length - 1] > 1e-5) cleanTs.push(ts[k]);
      }
      for (let k = 0; k < cleanTs.length - 1; k++) {
        const t0 = cleanTs[k], t1 = cleanTs[k + 1];
        const p0x = s.x1 + (s.x2 - s.x1) * t0;
        const p0y = s.y1 + (s.y2 - s.y1) * t0;
        const p1x = s.x1 + (s.x2 - s.x1) * t1;
        const p1y = s.y1 + (s.y2 - s.y1) * t1;
        const u = addVert(p0x, p0y);
        const v = addVert(p1x, p1y);
        if (u === v) continue;
        const key = u < v ? `${u}:${v}` : `${v}:${u}`;
        if (!uniqueUndir.has(key)) uniqueUndir.set(key, [u, v]);
      }
    }

    // Classify each sub-segment by normal probing; keep directed boundary edges with interior on +normal side
    const dirEdges = [];
    const outAdj = new Map();
    function pushDir(u, v) {
      const idx = dirEdges.length;
      dirEdges.push({ u, v, used: false });
      if (!outAdj.has(u)) outAdj.set(u, []);
      outAdj.get(u).push(idx);
    }

    uniqueUndir.forEach(([u, v]) => {
      const p = verts[u], q = verts[v];
      const dx = q[0] - p[0], dy = q[1] - p[1];
      const len = Math.hypot(dx, dy);
      if (len < 0.05) return;
      const mx = (p[0] + q[0]) * 0.5;
      const my = (p[1] + q[1]) * 0.5;
      const nx = -dy / len, ny = dx / len;
      const probe = Math.max(0.002, Math.min(0.04, len * 0.15));
      const aL = pointInMultiPoly(mx + nx * probe, my + ny * probe, ringsA);
      const bL = pointInMultiPoly(mx + nx * probe, my + ny * probe, ringsB);
      const aR = pointInMultiPoly(mx - nx * probe, my - ny * probe, ringsA);
      const bR = pointInMultiPoly(mx - nx * probe, my - ny * probe, ringsB);
      const inL = op === 'union' ? (aL || bL) : (aL && !bL);
      const inR = op === 'union' ? (aR || bR) : (aR && !bR);
      if (inL === inR) return;
      if (inL && !inR) pushDir(u, v);
      else pushDir(v, u);
    });

    // Trace closed boundary rings hugging interior at pinch vertices
    const resultRings = [];
    const TWO_PI = Math.PI * 2;
    for (let eIdx = 0; eIdx < dirEdges.length; eIdx++) {
      if (dirEdges[eIdx].used) continue;
      const startU = dirEdges[eIdx].u;
      const loop = [];
      let curIdx = eIdx;
      let guard = 0;
      while (curIdx !== -1 && guard++ < dirEdges.length + 4) {
        const e = dirEdges[curIdx];
        e.used = true;
        loop.push(verts[e.u]);
        if (e.v === startU) {
          const cleaned = cleanRing(loop);
          if (cleaned.length >= 3) resultRings.push(cleaned);
          break;
        }
        const cand = (outAdj.get(e.v) || []).filter(i => !dirEdges[i].used);
        if (cand.length === 0) break;
        if (cand.length === 1) {
          curIdx = cand[0];
        } else {
          const pu = verts[e.u], pv = verts[e.v];
          const backAng = Math.atan2(pu[1] - pv[1], pu[0] - pv[0]);
          let bestI = cand[0];
          let bestDelta = Infinity;
          for (const ci of cand) {
            const pw = verts[dirEdges[ci].v];
            const outAng = Math.atan2(pw[1] - pv[1], pw[0] - pv[0]);
            let delta = (backAng - outAng) % TWO_PI;
            if (delta < 0) delta += TWO_PI;
            if (delta < 1e-6) delta = TWO_PI;
            if (delta < bestDelta) {
              bestDelta = delta;
              bestI = ci;
            }
          }
          curIdx = bestI;
        }
      }
    }
    return resultRings;
  }

  function sampleQuadBezier(x0, y0, cx, cy, x1, y1, steps = 20) {
    const pts = [];
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      pts.push([
        mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
        mt * mt * y0 + 2 * mt * t * cy + t * t * y1
      ]);
    }
    return pts;
  }

  function circleToRing(cx, cy, r, steps = 48) {
    const ring = [];
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      ring.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return ring;
  }

  function rectToRing(x, y, w, h) {
    return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  }

  function parsePathDToRings(dStr) {
    const tokens = (dStr || '').match(/[MLQZmlqz]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g) || [];
    const rings = [];
    let cur = [];
    let cmd = '';
    let i = 0;
    let cx = 0, cy = 0;
    while (i < tokens.length) {
      const tk = tokens[i];
      if (/^[MLQZmlqz]$/.test(tk)) {
        cmd = tk;
        i++;
        if (cmd === 'Z' || cmd === 'z') {
          if (cur.length >= 3) rings.push(cur);
          cur = [];
        }
        continue;
      }
      if (cmd === 'M' || cmd === 'L') {
        const x = parseFloat(tokens[i++]), y = parseFloat(tokens[i++]);
        if (cmd === 'M' && cur.length >= 3) { rings.push(cur); cur = []; }
        cur.push([x, y]);
        cx = x; cy = y;
        if (cmd === 'M') cmd = 'L';
      } else if (cmd === 'Q') {
        const qx = parseFloat(tokens[i++]), qy = parseFloat(tokens[i++]);
        const x = parseFloat(tokens[i++]), y = parseFloat(tokens[i++]);
        const sampled = sampleQuadBezier(cx, cy, qx, qy, x, y, 20);
        sampled.forEach(p => cur.push(p));
        cx = x; cy = y;
      } else {
        i++;
      }
    }
    if (cur.length >= 3) rings.push(cur);
    return rings.map(cleanRing).filter(r => r.length >= 3);
  }

  function parseOpenPathToPoints(el) {
    if (el.tagName === 'line') {
      return [
        [parseFloat(el.getAttribute('x1')) || 0, parseFloat(el.getAttribute('y1')) || 0],
        [parseFloat(el.getAttribute('x2')) || 0, parseFloat(el.getAttribute('y2')) || 0]
      ];
    }
    const dStr = el.getAttribute('d') || '';
    const tokens = dStr.match(/[MLQ]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g) || [];
    const pts = [];
    let cmd = '', i = 0, cx = 0, cy = 0;
    while (i < tokens.length) {
      const tk = tokens[i];
      if (/^[MLQ]$/.test(tk)) { cmd = tk; i++; continue; }
      if (cmd === 'M' || cmd === 'L') {
        const x = parseFloat(tokens[i++]), y = parseFloat(tokens[i++]);
        pts.push([x, y]);
        cx = x; cy = y;
        if (cmd === 'M') cmd = 'L';
      } else if (cmd === 'Q') {
        const qx = parseFloat(tokens[i++]), qy = parseFloat(tokens[i++]);
        const x = parseFloat(tokens[i++]), y = parseFloat(tokens[i++]);
        sampleQuadBezier(cx, cy, qx, qy, x, y, 24).forEach(p => pts.push(p));
        cx = x; cy = y;
      } else {
        i++;
      }
    }
    return pts;
  }

  function clipOpenPolylineOutside(pts, cutRings) {
    if (!pts || pts.length < 2 || !cutRings.length) return [pts];
    const cutSegs = segmentsFromRings(cutRings);
    const keptRuns = [];
    let currentRun = [];

    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i], p1 = pts[i + 1];
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1];
      const ts = [0, 1];
      for (const cs of cutSegs) {
        const dx2 = cs.x2 - cs.x1, dy2 = cs.y2 - cs.y1;
        const cross = dx * dy2 - dy * dx2;
        if (Math.abs(cross) > 1e-7) {
          const t = ((cs.x1 - p0[0]) * dy2 - (cs.y1 - p0[1]) * dx2) / cross;
          const u = ((cs.x1 - p0[0]) * dy - (cs.y1 - p0[1]) * dx) / cross;
          if (t > 1e-5 && t < 1 - 1e-5 && u >= -1e-5 && u <= 1 + 1e-5) ts.push(t);
        }
      }
      ts.sort((a, b) => a - b);
      for (let k = 0; k < ts.length - 1; k++) {
        const t0 = ts[k], t1 = ts[k + 1];
        if (t1 - t0 < 1e-5) continue;
        const tm = (t0 + t1) * 0.5;
        const mx = p0[0] + dx * tm, my = p0[1] + dy * tm;
        if (!pointInMultiPoly(mx, my, cutRings)) {
          const sPt = [p0[0] + dx * t0, p0[1] + dy * t0];
          const ePt = [p0[0] + dx * t1, p0[1] + dy * t1];
          if (currentRun.length === 0) {
            currentRun.push(sPt, ePt);
          } else {
            const last = currentRun[currentRun.length - 1];
            if (Math.hypot(last[0] - sPt[0], last[1] - sPt[1]) < 0.2) {
              currentRun.push(ePt);
            } else {
              if (currentRun.length >= 2) keptRuns.push(currentRun);
              currentRun = [sPt, ePt];
            }
          }
        } else if (currentRun.length >= 2) {
          keptRuns.push(currentRun);
          currentRun = [];
        }
      }
    }
    if (currentRun.length >= 2) keptRuns.push(currentRun);
    return keptRuns;
  }

  function shapeElToRings(el) {
    if (!el) return [];
    const tag = el.tagName.toLowerCase();
    let rings = [];
    if (tag === 'rect') {
      const x = parseFloat(el.getAttribute('x')) || 0;
      const y = parseFloat(el.getAttribute('y')) || 0;
      const w = parseFloat(el.getAttribute('width')) || 0;
      const h = parseFloat(el.getAttribute('height')) || 0;
      if (w > 1 && h > 1) rings = [rectToRing(x, y, w, h)];
    } else if (tag === 'circle') {
      const cx = parseFloat(el.getAttribute('cx')) || 0;
      const cy = parseFloat(el.getAttribute('cy')) || 0;
      const r = parseFloat(el.getAttribute('r')) || 0;
      if (r > 1) rings = [circleToRing(cx, cy, r, 48)];
    } else if (tag === 'polygon') {
      const pts = (el.getAttribute('points') || '').trim().split(/\s+/).filter(Boolean).map(p => p.split(',').map(Number));
      const cr = cleanRing(pts);
      if (cr.length >= 3) rings = [cr];
    } else if (tag === 'path') {
      rings = parsePathDToRings(el.getAttribute('d') || '');
    }
    // Apply SVG transform if any legacy transform attribute exists
    const tfStr = (el.getAttribute('transform') || '').trim();
    if (tfStr && rings.length && el.getCTM && el.parentElement && el.parentElement.getCTM) {
      try {
        const m = el.parentElement.getCTM().inverse().multiply(el.getCTM());
        rings = rings.map(r => r.map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]));
      } catch (_) {}
    }
    return rings;
  }

  function ringsToPathD(rings) {
    return rings.map(r => {
      if (!r.length) return '';
      const parts = r.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${Number(p[0].toFixed(2))} ${Number(p[1].toFixed(2))}`);
      return parts.join(' ') + ' Z';
    }).filter(Boolean).join(' ');
  }

  function transformPathD(dStr, fn) {
    const tokens = (dStr || '').match(/[MLQZmlqz]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g) || [];
    const out = [];
    let cmd = '', i = 0;
    while (i < tokens.length) {
      const tk = tokens[i];
      if (/^[MLQZmlqz]$/.test(tk)) {
        cmd = tk;
        out.push(tk);
        i++;
        continue;
      }
      if (cmd === 'M' || cmd === 'L') {
        const [nx, ny] = fn(parseFloat(tokens[i++]), parseFloat(tokens[i++]));
        out.push(Number(nx.toFixed(2)), Number(ny.toFixed(2)));
      } else if (cmd === 'Q') {
        const [qx, qy] = fn(parseFloat(tokens[i++]), parseFloat(tokens[i++]));
        const [nx, ny] = fn(parseFloat(tokens[i++]), parseFloat(tokens[i++]));
        out.push(Number(qx.toFixed(2)), Number(qy.toFixed(2)), Number(nx.toFixed(2)), Number(ny.toFixed(2)));
      } else {
        out.push(tokens[i++]);
      }
    }
    return out.join(' ');
  }

  return {
    polyBoolOp,
    multiPolysTouchOrOverlap,
    shapeElToRings,
    ringsToPathD,
    rectToRing,
    circleToRing,
    sampleQuadBezier,
    parseOpenPathToPoints,
    clipOpenPolylineOutside,
    transformPathD,
    cleanRing
  };
})();
