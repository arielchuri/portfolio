// 6. 3D Polyhedral Dice Engine (DCC + Standard + Coin, Zero Dependencies)
window.DarkElf = window.DarkElf || { state: {}, dom: {}, fn: {} };
window.DarkElf.initDice = function(host) {
  const {
    tabletop,
    PLAYER_SEATS,
    ALL_SEATS_MAP,
    rotatePointCW,
    scheduleAutoSave,
    personHandleInput,
    saveLocalFeedSnapshot
  } = host;

  const diceCanvas = document.getElementById('dice-canvas');
  if (!diceCanvas) return;
  const dCtx = diceCanvas.getContext('2d');
  const btnClearDice = document.getElementById('btn-clear-dice');
  const dicePopover = document.getElementById('dice-popover');

  // Vector & Quaternion Math
  function vDot(a, b) { return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }
  function vSub(a, b) { return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; }
  function vAdd(a, b) { return [a[0]+b[0], a[1]+b[1], a[2]+b[2]]; }
  function vScale(a, s) { return [a[0]*s, a[1]*s, a[2]*s]; }
  function vCross(a, b) {
    return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  }
  function vNorm(a) {
    const len = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0]/len, a[1]/len, a[2]/len];
  }
  function qNorm(q) {
    const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
    return [q[0]/l, q[1]/l, q[2]/l, q[3]/l];
  }
  function qMul(a, b) {
    return [
      a[3]*b[0] + a[0]*b[3] + a[1]*b[2] - a[2]*b[1],
      a[3]*b[1] - a[0]*b[2] + a[1]*b[3] + a[2]*b[0],
      a[3]*b[2] + a[0]*b[1] - a[1]*b[0] + a[2]*b[3],
      a[3]*b[3] - a[0]*b[0] - a[1]*b[1] - a[2]*b[2]
    ];
  }
  function qFromAxisAngle(axis, angle) {
    const n = vNorm(axis);
    const s = Math.sin(angle / 2);
    return [n[0]*s, n[1]*s, n[2]*s, Math.cos(angle / 2)];
  }
  function qFromTwoVectors(u, v) {
    const a = vNorm(u), b = vNorm(v);
    const d = vDot(a, b);
    if (d > 0.99999) return [0, 0, 0, 1];
    if (d < -0.99999) {
      let ortho = vCross([1, 0, 0], a);
      if (Math.hypot(...ortho) < 0.01) ortho = vCross([0, 1, 0], a);
      return qFromAxisAngle(ortho, Math.PI);
    }
    const c = vCross(a, b);
    return qNorm([c[0], c[1], c[2], 1 + d]);
  }
  function qSlerp(a, b, t) {
    let dot = a[0]*b[0] + a[1]*b[1] + a[2]*b[2] + a[3]*b[3];
    let bb = b;
    if (dot < 0) {
      dot = -dot;
      bb = [-b[0], -b[1], -b[2], -b[3]];
    }
    if (dot > 0.9995) {
      return qNorm([
        a[0] + t*(bb[0]-a[0]),
        a[1] + t*(bb[1]-a[1]),
        a[2] + t*(bb[2]-a[2]),
        a[3] + t*(bb[3]-a[3])
      ]);
    }
    const theta = Math.acos(Math.min(1, Math.max(-1, dot)));
    const sinT = Math.sin(theta);
    const wa = Math.sin((1 - t) * theta) / sinT;
    const wb = Math.sin(t * theta) / sinT;
    return [
      wa*a[0] + wb*bb[0],
      wa*a[1] + wb*bb[1],
      wa*a[2] + wb*bb[2],
      wa*a[3] + wb*bb[3]
    ];
  }
  function qRotateVec(q, v) {
    const qx = q[0], qy = q[1], qz = q[2], qw = q[3];
    const vx = v[0], vy = v[1], vz = v[2];
    const ix = qw*vx + qy*vz - qz*vy;
    const iy = qw*vy + qz*vx - qx*vz;
    const iz = qw*vz + qx*vy - qy*vx;
    const iw = -qx*vx - qy*vy - qz*vz;
    return [
      ix*qw + iw*(-qx) + iy*(-qz) - iz*(-qy),
      iy*qw + iw*(-qy) + iz*(-qx) - ix*(-qz),
      iz*qw + iw*(-qz) + ix*(-qy) - iy*(-qx)
    ];
  }

  function finalizeMesh(rawVerts, faceDefs) {
    // Normalize max radius to 1.0
    let maxR = 0;
    rawVerts.forEach(v => {
      const r = Math.hypot(v[0], v[1], v[2]);
      if (r > maxR) maxR = r;
    });
    const verts = rawVerts.map(v => [v[0]/maxR, v[1]/maxR, v[2]/maxR]);
    const faces = faceDefs.map(fd => {
      let idx = fd.verts.slice();
      let c = [0, 0, 0];
      idx.forEach(i => { c = vAdd(c, verts[i]); });
      c = vScale(c, 1 / idx.length);
      let n = vNorm(vCross(vSub(verts[idx[1]], verts[idx[0]]), vSub(verts[idx[2]], verts[idx[0]])));
      if (vDot(n, c) < 0) {
        idx.reverse();
        n = vScale(n, -1);
      }
      return {
        verts: idx,
        center: c,
        normal: n,
        label: fd.label || '',
        rollable: fd.rollable !== false
      };
    });
    return { verts, faces };
  }

  // Polyhedral Generators for all 16 dice types
  const MESH_CACHE = {};
  function getDiceMesh(dieType) {
    if (MESH_CACHE[dieType]) return MESH_CACHE[dieType];
    let mesh;
    const PHI = (1 + Math.sqrt(5)) / 2;

    if (dieType === 'd2') {
      // Coin: 18-sided thin disc
      const N = 18;
      const r = 1.0, h = 0.14;
      const verts = [];
      const topIdx = [], botIdx = [];
      for (let i = 0; i < N; i++) {
        const a = (2 * Math.PI * i) / N;
        verts.push([r * Math.cos(a), r * Math.sin(a), h]);
        topIdx.push(i);
      }
      for (let i = 0; i < N; i++) {
        const a = (2 * Math.PI * i) / N;
        verts.push([r * Math.cos(a), r * Math.sin(a), -h]);
        botIdx.push(N + i);
      }
      const faces = [
        { verts: topIdx, label: '1', rollable: true },
        { verts: botIdx.slice().reverse(), label: '2', rollable: true }
      ];
      for (let i = 0; i < N; i++) {
        const ni = (i + 1) % N;
        faces.push({ verts: [i, ni, N + ni, N + i], label: '', rollable: false });
      }
      mesh = finalizeMesh(verts, faces);
    } else if (dieType === 'd3') {
      // Authentic DCC d3: chunky domed-end 3-sided barrel (3 wide rollable sides + beveled rounded caps)
      const n = 3;
      const r = 0.88, h = 0.62, rCap = 0.50, hCap = 0.86, domeZ = 0.94;
      const verts = [[0, 0, domeZ], [0, 0, -domeZ]];
      // Ring 1: top main (2..4), Ring 2: bottom main (5..7)
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n;
        verts.push([r * Math.cos(a), r * Math.sin(a), h]);
      }
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n;
        verts.push([r * Math.cos(a), r * Math.sin(a), -h]);
      }
      // Ring 3: top bevel (8..10), Ring 4: bottom bevel (11..13)
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n;
        verts.push([rCap * Math.cos(a), rCap * Math.sin(a), hCap]);
      }
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n;
        verts.push([rCap * Math.cos(a), rCap * Math.sin(a), -hCap]);
      }
      const faces = [];
      for (let i = 0; i < n; i++) {
        const ni = (i + 1) % n;
        const t1 = 2 + i, t2 = 2 + ni;
        const b1 = 5 + i, b2 = 5 + ni;
        const ct1 = 8 + i, ct2 = 8 + ni;
        const cb1 = 11 + i, cb2 = 11 + ni;
        faces.push({ verts: [t1, b1, b2, t2], label: String(i + 1), rollable: true });
        faces.push({ verts: [t1, t2, ct2, ct1], label: '', rollable: false });
        faces.push({ verts: [0, ct1, ct2], label: '', rollable: false });
        faces.push({ verts: [b2, b1, cb1, cb2], label: '', rollable: false });
        faces.push({ verts: [1, cb2, cb1], label: '', rollable: false });
      }
      mesh = finalizeMesh(verts, faces);
    } else if (dieType === 'd5') {
      // Authentic DCC d5: Triangular Prism (2 equilateral triangle ends + 3 rectangular sides)
      const n = 3;
      const r = 1.0, h = 0.72;
      const verts = [];
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n - Math.PI / 2;
        verts.push([r * Math.cos(a), r * Math.sin(a), h]);
      }
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n - Math.PI / 2;
        verts.push([r * Math.cos(a), r * Math.sin(a), -h]);
      }
      const faces = [
        { verts: [0, 1, 2], label: '1', rollable: true },
        { verts: [5, 4, 3], label: '5', rollable: true }
      ];
      for (let i = 0; i < n; i++) {
        const ni = (i + 1) % n;
        faces.push({ verts: [i, n + i, n + ni, ni], label: String(i + 2), rollable: true });
      }
      mesh = finalizeMesh(verts, faces);
    } else if (dieType === 'd7') {
      // Authentic DCC d7: Pentagonal Prism (2 flat pentagon ends + 5 rectangular sides)
      const n = 5;
      const r = 1.0, h = 0.62;
      const verts = [];
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n - Math.PI / 2;
        verts.push([r * Math.cos(a), r * Math.sin(a), h]);
      }
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n - Math.PI / 2;
        verts.push([r * Math.cos(a), r * Math.sin(a), -h]);
      }
      const faces = [
        { verts: [0, 1, 2, 3, 4], label: '1', rollable: true },
        { verts: [9, 8, 7, 6, 5], label: '7', rollable: true }
      ];
      for (let i = 0; i < n; i++) {
        const ni = (i + 1) % n;
        faces.push({ verts: [i, n + i, n + ni, ni], label: String(i + 2), rollable: true });
      }
      mesh = finalizeMesh(verts, faces);
    } else if (dieType === 'd4') {
      const verts = [[1,1,1], [1,-1,-1], [-1,1,-1], [-1,-1,1]];
      const faces = [
        { verts: [0, 1, 2], label: '1' },
        { verts: [0, 2, 3], label: '2' },
        { verts: [0, 3, 1], label: '3' },
        { verts: [1, 3, 2], label: '4' }
      ];
      mesh = finalizeMesh(verts, faces);
    } else if (dieType === 'd6') {
      const verts = [
        [-1,-1, 1], [ 1,-1, 1], [ 1, 1, 1], [-1, 1, 1],
        [-1,-1,-1], [ 1,-1,-1], [ 1, 1,-1], [-1, 1,-1]
      ];
      const faces = [
        { verts: [0,1,2,3], label: '1' },
        { verts: [5,4,7,6], label: '6' },
        { verts: [1,5,6,2], label: '2' },
        { verts: [4,0,3,7], label: '5' },
        { verts: [3,2,6,7], label: '3' },
        { verts: [4,5,1,0], label: '4' }
      ];
      mesh = finalizeMesh(verts, faces);
    } else if (dieType === 'd8') {
      const verts = [[1,0,0], [-1,0,0], [0,1,0], [0,-1,0], [0,0,1], [0,0,-1]];
      const faces = [
        { verts: [4,0,2], label: '1' }, { verts: [4,2,1], label: '2' },
        { verts: [4,1,3], label: '3' }, { verts: [4,3,0], label: '4' },
        { verts: [5,2,0], label: '5' }, { verts: [5,1,2], label: '6' },
        { verts: [5,3,1], label: '7' }, { verts: [5,0,3], label: '8' }
      ];
      mesh = finalizeMesh(verts, faces);
    } else if (dieType === 'd10' || dieType === 'd10_tens' || dieType === 'd10_units' || dieType === 'd14' || dieType === 'd16' || dieType === 'd50') {
      const isTens = (dieType === 'd10_tens');
      const isUnits = (dieType === 'd10_units');
      const totalSides = (isTens || isUnits) ? 10 : parseInt(dieType.slice(1), 10);
      const pairs = totalSides / 2;
      const theta = Math.PI / pairs;
      const ringZ = pairs >= 20 ? 0.015 : (pairs === 5 ? 0.16 : 0.11);
      const apexZ = ringZ * (1 + Math.cos(theta)) / (1 - Math.cos(theta));
      const maxApex = pairs >= 20 ? 1.15 : (pairs === 5 ? 1.3 : 1.08);
      const scaleZ = apexZ > maxApex ? (maxApex / apexZ) : 1.0;
      const verts = [[0, 0, apexZ * scaleZ], [0, 0, -apexZ * scaleZ]];
      for (let i = 0; i < pairs; i++) {
        const a = (2 * Math.PI * i) / pairs;
        verts.push([Math.cos(a), Math.sin(a), ringZ * scaleZ]);
      }
      for (let i = 0; i < pairs; i++) {
        const a = (2 * Math.PI * (i + 0.5)) / pairs;
        verts.push([Math.cos(a), Math.sin(a), -ringZ * scaleZ]);
      }
      const faces = [];
      for (let i = 0; i < pairs; i++) {
        const ni = (i + 1) % pairs;
        const u1 = 2 + i, u2 = 2 + ni;
        const l1 = 2 + pairs + i, l2 = 2 + pairs + ((i - 1 + pairs) % pairs);
        const topNum = i * 2 + 1;
        const botNum = i * 2 + 2;
        const topLabel = isTens ? String(((topNum % 10) * 10)).padStart(2, '0') : (isUnits ? String(topNum % 10) : String(topNum));
        const botLabel = isTens ? String(((botNum % 10) * 10)).padStart(2, '0') : (isUnits ? String(botNum % 10) : String(botNum));
        faces.push({ verts: [0, u1, l1, u2], label: topLabel });
        faces.push({ verts: [1, l2, u1, l1], label: botLabel });
      }
      mesh = finalizeMesh(verts, faces);
    } else if (dieType === 'd12') {
      const inv = 1 / PHI;
      const verts = [
        [-1,-1,-1],[-1,-1, 1],[-1, 1,-1],[-1, 1, 1],
        [ 1,-1,-1],[ 1,-1, 1],[ 1, 1,-1],[ 1, 1, 1],
        [0,-inv,-PHI],[0,-inv, PHI],[0, inv,-PHI],[0, inv, PHI],
        [-inv,-PHI,0],[-inv, PHI,0],[ inv,-PHI,0],[ inv, PHI,0],
        [-PHI,0,-inv],[-PHI,0, inv],[ PHI,0,-inv],[ PHI,0, inv]
      ];
      const pentFaces = [
        [3,11,9,1,17],[3,17,16,2,13],[3,13,15,7,11],[11,7,19,5,9],
        [9,5,14,12,1],[1,12,0,16,17],[2,16,0,8,10],[2,10,6,15,13],
        [7,15,6,18,19],[5,19,18,4,14],[12,14,4,8,0],[10,8,4,18,6]
      ];
      const faces = pentFaces.map((vf, idx) => ({ verts: vf, label: String(idx + 1) }));
      mesh = finalizeMesh(verts, faces);
    } else if (dieType === 'd20') {
      const verts = [
        [-1, PHI, 0],[ 1, PHI, 0],[-1,-PHI, 0],[ 1,-PHI, 0],
        [ 0,-1, PHI],[ 0, 1, PHI],[ 0,-1,-PHI],[ 0, 1,-PHI],
        [ PHI, 0,-1],[ PHI, 0, 1],[-PHI, 0,-1],[-PHI, 0, 1]
      ];
      const triFaces = [
        [0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],
        [1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],
        [3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],
        [4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]
      ];
      const faces = triFaces.map((vf, idx) => ({ verts: vf, label: String(idx + 1) }));
      mesh = finalizeMesh(verts, faces);
    } else if (dieType === 'd24') {
      // Deltoidal Icositetrahedron (26 vertices, 24 planar kite faces)
      const a = Math.SQRT2;
      const b = 1.0;
      const c = 0.773459;
      const verts = [];
      const vMap = new Map();
      function addV(x, y, z) {
        const key = `${x.toFixed(4)},${y.toFixed(4)},${z.toFixed(4)}`;
        if (vMap.has(key)) return vMap.get(key);
        const idx = verts.length;
        verts.push([x, y, z]);
        vMap.set(key, idx);
        return idx;
      }
      const faces = [];
      let num = 1;
      const signs = [-1, 1];
      // For each of the 6 axial directions, 4 kites meet around it
      for (let axis = 0; axis < 3; axis++) {
        for (const sA of signs) {
          const pA = [0, 0, 0];
          pA[axis] = sA * a;
          const iA = addV(...pA);
          const o1 = (axis + 1) % 3;
          const o2 = (axis + 2) % 3;
          for (const s1 of signs) {
            for (const s2 of signs) {
              const pC = [0, 0, 0];
              pC[axis] = sA * c; pC[o1] = s1 * c; pC[o2] = s2 * c;
              const pB1 = [0, 0, 0];
              pB1[axis] = sA * b; pB1[o1] = s1 * b;
              const pB2 = [0, 0, 0];
              pB2[axis] = sA * b; pB2[o2] = s2 * b;
              faces.push({
                verts: [iA, addV(...pB1), addV(...pC), addV(...pB2)],
                label: String(num++)
              });
            }
          }
        }
      }
      mesh = finalizeMesh(verts, faces);
    } else if (dieType === 'd30') {
      // Rhombic Triacontahedron (32 vertices, 30 golden rhombic faces)
      const inv = 1 / PHI;
      const icoVerts = [
        [0, 1, PHI],[0,-1, PHI],[0, 1,-PHI],[0,-1,-PHI],
        [1, PHI, 0],[-1, PHI, 0],[1,-PHI, 0],[-1,-PHI, 0],
        [PHI, 0, 1],[PHI, 0,-1],[-PHI, 0, 1],[-PHI, 0,-1]
      ];
      const dodVerts = [];
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          for (const sz of [-1, 1]) dodVerts.push([sx, sy, sz]);
        }
      }
      for (const s1 of [-1, 1]) {
        for (const s2 of [-1, 1]) {
          dodVerts.push([0, s1 * PHI, s2 * inv]);
          dodVerts.push([s1 * PHI, s2 * inv, 0]);
          dodVerts.push([s2 * inv, 0, s1 * PHI]);
        }
      }
      const verts = [...icoVerts, ...dodVerts];
      const faces = [];
      let num = 1;
      for (let i = 0; i < icoVerts.length; i++) {
        for (let j = i + 1; j < icoVerts.length; j++) {
          const dist = Math.hypot(...vSub(icoVerts[i], icoVerts[j]));
          if (Math.abs(dist - 2.0) < 0.05) {
            const mid = vScale(vAdd(icoVerts[i], icoVerts[j]), 0.5);
            // Find 2 dodecahedron vertices closest to mid
            const ranked = dodVerts.map((dv, di) => ({
              idx: icoVerts.length + di,
              d: Math.hypot(...vSub(dv, mid))
            })).sort((x, y) => x.d - y.d);
            faces.push({
              verts: [i, ranked[0].idx, j, ranked[1].idx],
              label: String(num++)
            });
          }
        }
      }
      mesh = finalizeMesh(verts, faces);
    }

    MESH_CACHE[dieType] = mesh;
    return mesh;
  }

  // Active Dice Simulation State
  let activeDice = [];
  let animFrameId = null;
  let fadeWakeTimer = null;
  let lastFrameTs = 0;
  const DIE_HOLD_MS = 5000;
  const DIE_FADE_MS = 7000;
  const DIE_TOTAL_LIFE_MS = DIE_HOLD_MS + DIE_FADE_MS;
  const DIE_REMOVE_FADE_MS = 300;
  const DIE_DRAG_DEADZONE_PX = 12;

  const diceTotalHud = document.getElementById('dice-total-hud');
  const diceHudExpr = document.getElementById('dice-hud-expr');
  const diceHudTotal = document.getElementById('dice-hud-total');
  const diceHudDetail = document.getElementById('dice-hud-detail');
  let diceHudTimer = null;
  const shownHudRollIds = new Set();

  // Interactive Popup & Selection State
  const dieActionPopup = document.getElementById('die-action-popup');
  const diePopupLabel = document.getElementById('die-popup-label');
  const btnDieLock = document.getElementById('btn-die-lock');
  const btnDieUnlock = document.getElementById('btn-die-unlock');
  const btnDieReroll = document.getElementById('btn-die-reroll');
  const btnDieRemove = document.getElementById('btn-die-remove');
  const diePopupHint = document.getElementById('die-popup-hint');
  const diceDragStatus = document.getElementById('dice-drag-status');

  const selectedDieIds = new Set();
  const pendingSpawnTimers = new Set();
  const recentlyRemovedDieIds = new Map();
  let popupOpen = false;
  let dragState = null;

  function markDieRemoved(id, nowMs = performance.now()) {
    if (!id) return;
    recentlyRemovedDieIds.set(id, nowMs);
    if (recentlyRemovedDieIds.size > 120) {
      for (const [k, ts] of recentlyRemovedDieIds) {
        if (nowMs - ts > 15000) recentlyRemovedDieIds.delete(k);
      }
    }
  }

  function isDieRecentlyRemoved(id, nowMs = performance.now()) {
    const ts = recentlyRemovedDieIds.get(id);
    if (ts == null) return false;
    if (nowMs - ts > 15000) {
      recentlyRemovedDieIds.delete(id);
      return false;
    }
    return true;
  }

  function clearPendingSpawnTimers() {
    pendingSpawnTimers.forEach(t => clearTimeout(t));
    pendingSpawnTimers.clear();
  }

  function createSeededRng(seed) {
    let s = (seed >>> 0) || 1;
    return function() {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function generateDieId() {
    return `die-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function generatePairId() {
    return `pair-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  }

  function generateDieSeed() {
    return (secureRandInt(0x7FFFFFFE) + 1) >>> 0;
  }

  function showDiceDragStatus(msg) {
    if (!diceDragStatus) return;
    if (!msg) {
      diceDragStatus.hidden = true;
      diceDragStatus.textContent = '';
      return;
    }
    diceDragStatus.textContent = msg;
    diceDragStatus.hidden = false;
  }

  function getDieFadeElapsed(d, nowMs) {
    const accum = d.fadeAccumMs || 0;
    if (d.fadeResumedAt == null) return accum;
    return accum + Math.max(0, nowMs - d.fadeResumedAt);
  }

  function isDieFadePaused(d) {
    if (!d) return true;
    if (d.locked || d.manualSet) return true;
    if (selectedDieIds.has(d.id)) return true;
    if (dragState && dragState.dieIds.has(d.id)) return true;
    return false;
  }

  function syncDieFadePause(d, nowMs) {
    if (!d || !d.settled || d.fadeMode === 'removing') return;
    if (isDieFadePaused(d)) {
      if (d.fadeResumedAt != null) {
        d.fadeAccumMs = (d.fadeAccumMs || 0) + Math.max(0, nowMs - d.fadeResumedAt);
        d.fadeResumedAt = null;
      }
    } else {
      if (d.fadeResumedAt == null) {
        if ((d.fadeAccumMs || 0) > DIE_TOTAL_LIFE_MS - 2500) {
          d.fadeAccumMs = DIE_TOTAL_LIFE_MS - 2500;
        }
        d.fadeResumedAt = nowMs;
      }
    }
  }

  function syncAllFadePauses(nowMs = performance.now()) {
    activeDice.forEach(d => syncDieFadePause(d, nowMs));
  }

  function computeDieOpacity(d, nowMs) {
    if (d.fadeMode === 'removing') {
      const el = Math.max(0, nowMs - (d.removeStartedAt || nowMs));
      return Math.max(0, 1 - el / DIE_REMOVE_FADE_MS);
    }
    if (!d.settled || isDieFadePaused(d)) return 1;
    const elapsed = getDieFadeElapsed(d, nowMs);
    if (elapsed <= DIE_HOLD_MS) return 1;
    const t = Math.min(1, (elapsed - DIE_HOLD_MS) / DIE_FADE_MS);
    return Math.max(0, 1 - t);
  }

  function getLinkedDice(die) {
    if (!die) return [];
    if (die.pairId) {
      const pair = activeDice.filter(x => x.pairId === die.pairId && x.fadeMode !== 'removing');
      if (pair.length > 0) return pair;
    }
    return die.fadeMode !== 'removing' ? [die] : [];
  }

  function isDieGroupSettled(die) {
    if (!die || !die.settled || die.fadeMode === 'removing') return false;
    if (die.pairId) {
      const members = activeDice.filter(x => x.pairId === die.pairId && x.fadeMode !== 'removing');
      return members.length > 0 && members.every(x => x.settled);
    }
    return true;
  }

  function pruneAndExpandSelection() {
    const validIds = new Set();
    const pairIds = new Set();
    activeDice.forEach(d => {
      if (!isDieGroupSettled(d)) return;
      if (selectedDieIds.has(d.id)) {
        validIds.add(d.id);
        if (d.pairId) pairIds.add(d.pairId);
      }
    });
    if (pairIds.size > 0) {
      activeDice.forEach(d => {
        if (isDieGroupSettled(d) && d.pairId && pairIds.has(d.pairId)) {
          validIds.add(d.id);
        }
      });
    }
    selectedDieIds.clear();
    validIds.forEach(id => selectedDieIds.add(id));
    return activeDice.filter(d => selectedDieIds.has(d.id));
  }

  function getSelectionKind(diceArr) {
    if (!diceArr || diceArr.length === 0) return 'none';
    const allLocked = diceArr.every(d => d.locked);
    if (allLocked) return 'locked';
    const allUnlocked = diceArr.every(d => !d.locked);
    if (allUnlocked) return 'unlocked';
    return 'mixed';
  }

  function countLogicalDice(diceArr) {
    const seenPairs = new Set();
    let count = 0;
    diceArr.forEach(d => {
      if (d.pairId) {
        if (!seenPairs.has(d.pairId)) {
          seenPairs.add(d.pairId);
          count++;
        }
      } else {
        count++;
      }
    });
    return count;
  }

  function computePercentilePairValue(pairDice) {
    const tensDie = pairDice.find(d => d.dieType === 'd10_tens');
    const unitsDie = pairDice.find(d => d.dieType === 'd10_units');
    const tens = tensDie ? (parseInt(tensDie.result, 10) || 0) : 0;
    const units = unitsDie ? (parseInt(unitsDie.result, 10) || 0) : 0;
    return (tens === 0 && units === 0) ? 100 : (tens + units);
  }

  function serializeSingleDie(d) {
    return {
      id: d.id,
      pairId: d.pairId || null,
      dieType: d.dieType,
      result: String(d.result != null ? d.result : ''),
      targetFaceIdx: d.targetFaceIdx,
      color: d.color || USER_COLOR,
      x: Math.round(d.x * 100) / 100,
      y: Math.round(d.y * 100) / 100,
      z: Math.round(d.z * 100) / 100,
      q: Array.isArray(d.q) ? d.q.slice(0, 4) : [0, 0, 0, 1],
      locked: !!d.locked,
      manualSet: !!d.manualSet,
      rollId: d.rollId || null,
      rollExpr: d.rollExpr || '',
      rollTotal: d.rollTotal != null ? d.rollTotal : null,
      rollDetail: d.rollDetail || '',
      rollUserName: d.rollUserName || '',
      rollReason: d.rollReason || '',
      rollSpecCount: d.rollSpecCount || 1
    };
  }

  function deserializeLockedDie(sd) {
    if (!sd || !sd.dieType) return null;
    const mesh = getDiceMesh(sd.dieType);
    if (!mesh) return null;
    const radius = getDieRadius(sd.dieType);
    let faceIdx = typeof sd.targetFaceIdx === 'number' && mesh.faces[sd.targetFaceIdx] ? sd.targetFaceIdx : -1;
    if (faceIdx < 0) {
      const matchIdx = mesh.faces.findIndex(f => f.rollable && f.label === String(sd.result));
      faceIdx = matchIdx >= 0 ? matchIdx : Math.max(0, mesh.faces.findIndex(f => f.rollable));
    }
    const hasValidQuat = Array.isArray(sd.q) && sd.q.length === 4 && sd.q.every(Number.isFinite) && Math.hypot(sd.q[0], sd.q[1], sd.q[2], sd.q[3]) > 1e-6;
    const q = hasValidQuat ? qNorm(sd.q) : computeTargetQuatForFace(mesh, faceIdx, sd.dieType);
    const margin = radius + 36;
    const wx = Number.isFinite(sd.x) ? Math.max(margin, Math.min(WORLD_SIZE - margin, sd.x)) : WORLD_SIZE / 2;
    const wy = Number.isFinite(sd.y) ? Math.max(margin, Math.min(WORLD_SIZE - margin, sd.y)) : WORLD_SIZE / 2;
    const wz = radius * 0.72;
    const oldTs = performance.now() - 10000;
    if (sd.rollId) shownHudRollIds.add(sd.rollId);
    return {
      id: sd.id || generateDieId(),
      pairId: sd.pairId || null,
      dieType: sd.dieType,
      result: String(sd.result != null ? sd.result : (mesh.faces[faceIdx] ? mesh.faces[faceIdx].label : '1')),
      rollId: sd.rollId || null,
      rollExpr: sd.rollExpr || '',
      rollTotal: sd.rollTotal != null ? sd.rollTotal : null,
      rollDetail: sd.rollDetail || '',
      rollUserName: sd.rollUserName || '',
      rollReason: sd.rollReason || '',
      rollSpecCount: sd.rollSpecCount || 1,
      mesh: mesh,
      radius: radius,
      color: sd.color || USER_COLOR,
      x: wx,
      y: wy,
      z: wz,
      vx: 0,
      vy: 0,
      vz: 0,
      q: q,
      wx: 0,
      wy: 0,
      wz: 0,
      targetFaceIdx: faceIdx,
      targetQ: q,
      settled: true,
      settledAt: oldTs,
      age: 3,
      locked: sd.locked !== undefined ? !!sd.locked : !sd.manualSet,
      manualSet: !!sd.manualSet,
      fadeMode: 'normal',
      fadeAccumMs: 0,
      fadeResumedAt: null,
      removeStartedAt: null
    };
  }

  function getTabletopProjectionContext() {
    const viewW = tabletop.clientWidth || 1000;
    const viewH = tabletop.clientHeight || 800;
    const tf = window.getTabletopTransform ? window.getTabletopTransform() : { scale: 1, panX: 0, panY: 0, tilt: 0, bearing: 0, activeLiftedItem: null };
    const tScale = tf.scale || 1;
    const tPanX = tf.panX || 0;
    const tPanY = tf.panY || 0;
    const tTilt = tf.tilt || 0;
    const tBearing = tf.bearing || 0;
    const tiltRad = (tTilt * Math.PI) / 180;
    const bearRad = (tBearing * Math.PI) / 180;
    return {
      viewW,
      viewH,
      tf,
      tScale,
      tPanX,
      tPanY,
      tTilt,
      tBearing,
      tiltRad,
      bearRad,
      cosB: Math.cos(bearRad),
      sinB: Math.sin(bearRad),
      cosT: Math.cos(tiltRad),
      sinT: Math.sin(tiltRad),
      persp: 3200
    };
  }

  function projectWorldPoint(wxIn, wyIn, radius, ctx) {
    const half = WORLD_SIZE / 2;
    const vp = rotatePointCW(wxIn, wyIn, half, half, host.getCurrentViewRotation());
    const cx = vp.x - half;
    const cy = vp.y - half;
    const bx = cx * ctx.cosB - cy * ctx.sinB;
    const by = cx * ctx.sinB + cy * ctx.cosB;
    const tx = bx;
    const ty = by * ctx.cosT;
    const tz = by * ctx.sinT;
    const wx = (tx + half) * ctx.tScale + ctx.tPanX;
    const wy = (ty + half) * ctx.tScale + ctx.tPanY;
    const pFactor = ctx.persp / Math.max(100, ctx.persp - tz);
    const sx = (wx - ctx.viewW / 2) * pFactor + ctx.viewW / 2;
    const sy = (wy - ctx.viewH / 2) * pFactor + ctx.viewH / 2;
    const screenRadius = (radius || 38) * ctx.tScale * pFactor;
    return { sx, sy, screenRadius, pFactor };
  }

  function screenToWorldOnTable(clientX, clientY) {
    const rect = tabletop.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const ctx = getTabletopProjectionContext();
    const half = WORLD_SIZE / 2;
    const u = sx - ctx.viewW / 2;
    const v = sy - ctx.viewH / 2;
    const x0 = half * ctx.tScale + ctx.tPanX - ctx.viewW / 2;
    const y0 = half * ctx.tScale + ctx.tPanY - ctx.viewH / 2;
    const denom = ctx.cosT * ctx.tScale * ctx.persp + v * ctx.sinT;
    const safeDenom = Math.abs(denom) < 40 ? (denom < 0 ? -40 : 40) : denom;
    const by = ((v - y0) * ctx.persp) / safeDenom;
    const tz = by * ctx.sinT;
    const pFactor = ctx.persp / Math.max(100, ctx.persp - tz);
    const bx = (u / pFactor - x0) / ctx.tScale;
    const cx = bx * ctx.cosB + by * ctx.sinB;
    const cy = -bx * ctx.sinB + by * ctx.cosB;
    const invDeg = (360 - ((host.getCurrentViewRotation() % 360) + 360) % 360) % 360;
    return rotatePointCW(cx + half, cy + half, half, half, invDeg);
  }

  function hitTestDieAtClientPoint(clientX, clientY) {
    if (activeDice.length === 0) return null;
    const ctx = getTabletopProjectionContext();
    if (ctx.tf.activeLiftedItem) return null;
    const rect = tabletop.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const nowMs = performance.now();
    const sorted = activeDice
      .filter(d => isDieGroupSettled(d) && computeDieOpacity(d, nowMs) > 0.005)
      .sort((a, b) => (a.z - b.z) || (Number(!!a.locked) - Number(!!b.locked)));
    for (let i = sorted.length - 1; i >= 0; i--) {
      const d = sorted[i];
      const p = projectWorldPoint(d.x, d.y, d.radius, ctx);
      const hitR = Math.max(18, p.screenRadius * 1.15);
      if (Math.hypot(mx - p.sx, my - p.sy) <= hitR) {
        return d;
      }
    }
    return null;
  }

  function closeDieActionPopup(clearSelection = false) {
    popupOpen = false;
    if (dieActionPopup) dieActionPopup.hidden = true;
    if (clearSelection && selectedDieIds.size > 0) {
      selectedDieIds.clear();
      syncAllFadePauses(performance.now());
      scheduleFadeWakeup();
    }
  }

  function positionDieActionPopup() {
    if (!popupOpen || !dieActionPopup || dieActionPopup.hidden) return;
    const selDice = pruneAndExpandSelection();
    if (selDice.length === 0) {
      closeDieActionPopup(false);
      return;
    }
    const ctx = getTabletopProjectionContext();
    if (ctx.tf.activeLiftedItem) {
      closeDieActionPopup(true);
      return;
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, anyVisible = false;
    selDice.forEach(d => {
      const p = projectWorldPoint(d.x, d.y, d.radius, ctx);
      minX = Math.min(minX, p.sx - p.screenRadius);
      maxX = Math.max(maxX, p.sx + p.screenRadius);
      minY = Math.min(minY, p.sy - p.screenRadius);
      maxY = Math.max(maxY, p.sy + p.screenRadius);
      if (p.sx >= -p.screenRadius * 2 && p.sx <= ctx.viewW + p.screenRadius * 2 &&
          p.sy >= -p.screenRadius * 2 && p.sy <= ctx.viewH + p.screenRadius * 2) {
        anyVisible = true;
      }
    });
    if (!anyVisible) {
      dieActionPopup.style.visibility = 'hidden';
      return;
    }
    dieActionPopup.style.visibility = 'visible';
    // Reset position before measuring to prevent shrink-to-fit wrap near right viewport edge
    dieActionPopup.style.left = '0px';
    dieActionPopup.style.top = '0px';
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const pw = dieActionPopup.offsetWidth || 168;
    const ph = dieActionPopup.offsetHeight || 72;

    const allProjected = activeDice
      .filter(d => d.settled && d.fadeMode !== 'removing')
      .map(d => projectWorldPoint(d.x, d.y, d.radius, ctx));

    const rawCandidates = [
      { left: Math.round(cx - pw / 2), top: Math.round(minY - ph - 14) },
      { left: Math.round(cx - pw / 2), top: Math.round(maxY + 14) },
      { left: Math.round(maxX + 14), top: Math.round(cy - ph / 2) },
      { left: Math.round(minX - pw - 14), top: Math.round(cy - ph / 2) }
    ];

    let best = null;
    rawCandidates.forEach(cand => {
      const clampedLeft = Math.max(8, Math.min(ctx.viewW - pw - 8, cand.left));
      const clampedTop = Math.max(8, Math.min(ctx.viewH - ph - 8, cand.top));
      const clampPenalty = Math.abs(clampedLeft - cand.left) + Math.abs(clampedTop - cand.top);
      let overlaps = 0;
      allProjected.forEach(p => {
        const nearX = Math.max(clampedLeft, Math.min(p.sx, clampedLeft + pw));
        const nearY = Math.max(clampedTop, Math.min(p.sy, clampedTop + ph));
        if (Math.hypot(p.sx - nearX, p.sy - nearY) < p.screenRadius + 4) {
          overlaps++;
        }
      });
      const score = overlaps * 10000 + clampPenalty;
      if (!best || score < best.score) {
        best = { left: clampedLeft, top: clampedTop, score };
      }
    });

    dieActionPopup.style.left = `${best.left}px`;
    dieActionPopup.style.top = `${best.top}px`;
  }

  function openOrUpdateDieActionPopup() {
    if (!dieActionPopup) return;
    const selDice = pruneAndExpandSelection();
    if (selDice.length === 0) {
      closeDieActionPopup(false);
      return;
    }
    const kind = getSelectionKind(selDice);
    const logicalCount = countLogicalDice(selDice);
    const isSinglePair = logicalCount === 1 && selDice[0].pairId && selDice.every(d => d.pairId === selDice[0].pairId);

    if (diePopupLabel) {
      if (isSinglePair) {
        diePopupLabel.textContent = `D% = ${computePercentilePairValue(selDice)}${kind === 'locked' ? ' [LOCKED]' : ''}`;
      } else if (logicalCount === 1) {
        const d = selDice[0];
        diePopupLabel.textContent = `${d.dieType.toUpperCase()} = ${d.result}${d.locked ? ' [LOCKED]' : ''}`;
      } else {
        const lockedLogical = countLogicalDice(selDice.filter(d => d.locked));
        diePopupLabel.textContent = kind === 'mixed'
          ? `${logicalCount} DICE (${lockedLogical} LOCKED)`
          : `${logicalCount} DICE${kind === 'locked' ? ' [LOCKED]' : ''}`;
      }
    }

    if (btnDieLock) {
      btnDieLock.hidden = (kind === 'locked');
      btnDieLock.textContent = logicalCount > 1 ? 'Lock All' : 'Lock';
    }
    if (btnDieUnlock) {
      btnDieUnlock.hidden = (kind === 'unlocked');
      btnDieUnlock.textContent = logicalCount > 1 ? 'Unlock All' : 'Unlock';
    }
    if (btnDieReroll) {
      btnDieReroll.hidden = !(logicalCount > 1 && kind === 'unlocked');
      btnDieReroll.textContent = 'Reroll';
    }
    if (btnDieRemove) {
      btnDieRemove.textContent = logicalCount > 1 ? 'Remove All' : 'Remove';
    }
    if (diePopupHint) {
      if (kind === 'mixed') {
        diePopupHint.textContent = 'Mixed locked/unlocked: drag disabled.';
        diePopupHint.hidden = false;
      } else if (kind === 'locked') {
        diePopupHint.textContent = 'Drag to move. Unlock to reroll.';
        diePopupHint.hidden = false;
      } else if (logicalCount > 1) {
        diePopupHint.textContent = 'Drag or click Reroll to roll together.';
        diePopupHint.hidden = false;
      } else {
        diePopupHint.textContent = 'Drag to reroll. Shift-click to multi-select.';
        diePopupHint.hidden = false;
      }
    }

    popupOpen = true;
    dieActionPopup.hidden = false;
    positionDieActionPopup();
  }

  function showDiceTotalHud(meta) {
    if (!diceTotalHud || !diceHudTotal) return;
    if (diceHudTimer) {
      clearTimeout(diceHudTimer);
      diceHudTimer = null;
    }
    if (diceHudExpr) {
      const prefix = meta.userName ? `${meta.userName} · ` : '';
      diceHudExpr.textContent = `${prefix}${meta.expr || 'ROLL'}`;
    }
    diceHudTotal.textContent = String(meta.total != null ? meta.total : '');
    if (diceHudDetail) {
      const parts = [];
      if (meta.specCount > 1 && meta.detail) parts.push(meta.detail);
      if (meta.reason) parts.push(meta.reason);
      diceHudDetail.textContent = parts.join(' — ');
      diceHudDetail.style.display = parts.length ? 'block' : 'none';
    }
    diceTotalHud.classList.remove('is-visible');
    void diceTotalHud.offsetWidth; // restart pop-in keyframe
    diceTotalHud.classList.add('is-visible');
    diceHudTimer = setTimeout(() => {
      diceTotalHud.classList.remove('is-visible');
      diceHudTimer = null;
    }, 8000);
  }

  function hideDiceTotalHud() {
    if (diceHudTimer) {
      clearTimeout(diceHudTimer);
      diceHudTimer = null;
    }
    if (diceTotalHud) diceTotalHud.classList.remove('is-visible');
  }

  function getDieRadius(dieType) {
    if (dieType === 'd50') return 76;
    if (dieType === 'd30') return 54;
    if (dieType === 'd24') return 48;
    if (dieType === 'd2') return 34;
    if (dieType === 'd20') return 42;
    if (dieType === 'd12' || dieType === 'd16' || dieType === 'd14') return 40;
    return 38;
  }

  function computeTargetQuatForFace(mesh, faceIndex, dieType, rng = Math.random) {
    const face = mesh.faces[faceIndex];
    // For d4, orient winning face slightly toward camera-front (+Y, +Z) so it is upright and readable
    const upDir = (dieType === 'd4') ? vNorm([0, 0.94, 0.34]) : [0, 0, 1];
    const baseQ = qFromTwoVectors(face.normal, upDir);
    // Random yaw around Z so settled dice look natural
    const yaw = (rng() - 0.5) * 1.4;
    return qMul(qFromAxisAngle([0, 0, 1], yaw), baseQ);
  }

  function spawnPhysicalDie(spec, originWx, originWy, targetWx, targetWy, colorHex, indexOffset, rollMeta) {
    const rng = createSeededRng(spec.seed || generateDieSeed());
    const mesh = getDiceMesh(spec.dieType);
    const rollableFaces = mesh.faces
      .map((f, idx) => ({ f, idx }))
      .filter(item => item.f.rollable);

    let chosen = rollableFaces.find(item => item.f.label === spec.label);
    if (!chosen) chosen = rollableFaces[0];

    const radius = getDieRadius(spec.dieType);
    const hasExplicitOrigin = Number.isFinite(spec.originWx) && Number.isFinite(spec.originWy);
    const hasExplicitVel = Number.isFinite(spec.vx) && Number.isFinite(spec.vy);

    let spawnX, spawnY, vx, vy;
    if (hasExplicitOrigin && hasExplicitVel) {
      const margin = radius + 36;
      spawnX = Math.max(margin, Math.min(WORLD_SIZE - margin, spec.originWx));
      spawnY = Math.max(margin, Math.min(WORLD_SIZE - margin, spec.originWy));
      vx = spec.vx;
      vy = spec.vy;
    } else {
      const spreadAngle = (indexOffset - 0.5) * 0.25 + (rng() - 0.5) * 0.4;
      const dx = targetWx - originWx;
      const dy = targetWy - originWy;
      const dist = Math.hypot(dx, dy) || 400;
      const dirX = (dx / dist) * Math.cos(spreadAngle) - (dy / dist) * Math.sin(spreadAngle);
      const dirY = (dx / dist) * Math.sin(spreadAngle) + (dy / dist) * Math.cos(spreadAngle);
      const speed = 390 + rng() * 170;
      vx = dirX * speed;
      vy = dirY * speed;
      spawnX = originWx + (rng() - 0.5) * 60;
      spawnY = originWy + (rng() - 0.5) * 60;
    }

    return {
      id: spec.dieId || generateDieId(),
      pairId: spec.pairId || null,
      dieType: spec.dieType,
      result: spec.label,
      rollId: rollMeta ? rollMeta.rollId : null,
      rollExpr: rollMeta ? rollMeta.expr : '',
      rollTotal: rollMeta ? rollMeta.total : null,
      rollDetail: rollMeta ? rollMeta.detail : '',
      rollUserName: rollMeta ? rollMeta.userName : '',
      rollReason: rollMeta ? rollMeta.reason : '',
      rollSpecCount: rollMeta ? rollMeta.specCount : 1,
      mesh: mesh,
      radius: radius,
      color: spec.color || colorHex || USER_COLOR,
      x: spawnX,
      y: spawnY,
      z: hasExplicitOrigin ? (radius * 0.72 + 45 + rng() * 30) : (85 + rng() * 35),
      vx: vx,
      vy: vy,
      vz: hasExplicitOrigin ? (190 + rng() * 110) : (180 + rng() * 95),
      q: qNorm([rng() - 0.5, rng() - 0.5, rng() - 0.5, rng() - 0.5]),
      wx: (-vy / radius) + (rng() - 0.5) * 4,
      wy: (vx / radius) + (rng() - 0.5) * 4,
      wz: (rng() - 0.5) * 5,
      targetFaceIdx: chosen.idx,
      targetQ: computeTargetQuatForFace(mesh, chosen.idx, spec.dieType, rng),
      settled: false,
      settledAt: null,
      age: 0,
      locked: false,
      fadeMode: 'normal',
      fadeAccumMs: 0,
      fadeResumedAt: null,
      removeStartedAt: null
    };
  }

  let critAudioCtx = null;
  function getCritAudioCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!critAudioCtx) critAudioCtx = new Ctx();
    if (critAudioCtx.state === 'suspended') critAudioCtx.resume();
    return critAudioCtx;
  }

  function playCritSwordBling() {
    try {
      const ctx = getCritAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;

      // Brief steel-draw shimmer scrape
      const bufLen = Math.floor(ctx.sampleRate * 0.11);
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        ch[i] = (Math.random() * 2 - 1) * Math.sin((i / bufLen) * Math.PI);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2400, now);
      hp.frequency.exponentialRampToValueAtTime(5200, now + 0.1);
      hp.Q.setValueAtTime(2.4, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.24, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      noise.connect(hp);
      hp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);

      // Metallic blade harmonic ring (sword bling)
      const partials = [
        { freq: 1174.66, amp: 0.22, dur: 0.62, type: 'triangle' },
        { freq: 2349.32, amp: 0.16, dur: 0.56, type: 'sine' },
        { freq: 3135.96, amp: 0.12, dur: 0.48, type: 'sine' },
        { freq: 4698.63, amp: 0.08, dur: 0.36, type: 'sine' }
      ];
      partials.forEach((p, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const t0 = now + idx * 0.014;
        osc.type = p.type;
        osc.frequency.setValueAtTime(p.freq, t0);
        osc.frequency.exponentialRampToValueAtTime(p.freq * 1.008, t0 + p.dur);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(p.amp, t0 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, t0 + p.dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + p.dur + 0.02);
      });
    } catch (_) {}
  }

  function playFumbleGhostSigh() {
    try {
      const ctx = getCritAudioCtx();
      if (!ctx) return;
      const now = ctx.currentTime;
      const dur = 0.92;

      // Breathy airy exhale
      const bufLen = Math.floor(ctx.sampleRate * dur);
      const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < bufLen; i++) {
        const env = Math.pow(Math.sin((i / bufLen) * Math.PI), 1.3);
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(760, now);
      bp.frequency.exponentialRampToValueAtTime(240, now + dur);
      bp.Q.setValueAtTime(3.6, now);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.linearRampToValueAtTime(0.28, now + 0.14);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);

      // Two detuned descending ghostly voices with subtle vibrato
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(5.4, now);
      lfoGain.gain.setValueAtTime(9, now);
      lfo.connect(lfoGain);
      lfo.start(now);
      lfo.stop(now + dur + 0.04);

      [[440, 215, 0.14], [447, 208, 0.11]].forEach(([f0, f1, amp]) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(f0, now);
        osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
        lfoGain.connect(osc.frequency);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(amp, now + 0.16);
        g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + dur + 0.04);
      });
    } catch (_) {}
  }

  function stepPhysics(dt) {
    const GRAVITY = -2600;
    const RESTITUTION = 0.46;
    let anyMoving = false;
    const nowMs = performance.now();

    activeDice.forEach(d => {
      if (d.settled) return;
      anyMoving = true;
      d.age += dt;

      // Gravity & linear integration
      d.vz += GRAVITY * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;

      // Table surface bounce & no-slip rolling coupling: w = (-vy/R, vx/R, wz)
      const floorZ = d.radius * 0.72;
      if (d.z <= floorZ) {
        d.z = floorZ;
        const rollWx = -d.vy / d.radius;
        const rollWy = d.vx / d.radius;
        if (Math.abs(d.vz) > 130) {
          d.vz = -d.vz * RESTITUTION;
          d.vx *= 0.84;
          d.vy *= 0.84;
          d.wx = d.wx * 0.4 + rollWx * 0.6;
          d.wy = d.wy * 0.4 + rollWy * 0.6;
          d.wz *= 0.65;
        } else {
          d.vz = 0;
          d.vx *= Math.pow(0.06, dt);
          d.vy *= Math.pow(0.06, dt);
          const grip = Math.min(1, dt * 14);
          d.wx = d.wx * (1 - grip) + (-d.vy / d.radius) * grip;
          d.wy = d.wy * (1 - grip) + (d.vx / d.radius) * grip;
          d.wz *= Math.pow(0.04, dt);
        }
      }

      // World wall deflection (keep inside 3000x3000 table)
      const margin = d.radius + 36;
      if (d.x < margin) { d.x = margin; d.vx = Math.abs(d.vx) * 0.7; }
      if (d.x > WORLD_SIZE - margin) { d.x = WORLD_SIZE - margin; d.vx = -Math.abs(d.vx) * 0.7; }
      if (d.y < margin) { d.y = margin; d.vy = Math.abs(d.vy) * 0.7; }
      if (d.y > WORLD_SIZE - margin) { d.y = WORLD_SIZE - margin; d.vy = -Math.abs(d.vy) * 0.7; }

      // Angular integration
      const wLen = Math.hypot(d.wx, d.wy, d.wz);
      if (wLen > 0.001) {
        const dq = qFromAxisAngle([d.wx, d.wy, d.wz], wLen * dt);
        d.q = qNorm(qMul(dq, d.q));
      }

      // Smoothly snap orientation onto winning face as die slows down near floor
      const linSpeed = Math.hypot(d.vx, d.vy, d.vz);
      if (d.z <= floorZ + 4 && (linSpeed < 165 || d.age > 1.55)) {
        d.q = qSlerp(d.q, d.targetQ, Math.min(1, dt * 11));
      }

      if ((linSpeed < 16 && wLen < 0.4 && d.z <= floorZ + 1) || d.age > 2.4) {
        d.vx = 0; d.vy = 0; d.vz = 0;
        d.z = floorZ;
        d.q = d.targetQ;
        d.settled = true;
        if (!d.settledAt) d.settledAt = nowMs;
        if (!d._critSoundPlayed && (d.rollSpecCount || 1) === 1 && d.dieType === 'd20') {
          const nVal = Number(d.result);
          if (nVal === 20) {
            d._critSoundPlayed = true;
            playCritSwordBling();
          } else if (nVal === 1) {
            d._critSoundPlayed = true;
            playFumbleGhostSigh();
          }
        }
        d.fadeAccumMs = 0;
        d.fadeResumedAt = isDieFadePaused(d) ? null : nowMs;
        // Synchronize d% pair fade timers once all pair members settle so both halves fade together
        if (d.pairId) {
          const pairMembers = activeDice.filter(x => x.pairId === d.pairId && x.fadeMode !== 'removing');
          if (pairMembers.every(x => x.settled)) {
            pairMembers.forEach(x => {
              if (!x.locked) {
                x.fadeAccumMs = 0;
                x.fadeResumedAt = isDieFadePaused(x) ? null : nowMs;
              }
            });
          }
        }
      }
    });

    // Die-to-die elastic collisions
    for (let i = 0; i < activeDice.length; i++) {
      for (let j = i + 1; j < activeDice.length; j++) {
        const a = activeDice[i], b = activeDice[j];
        if (a.settled && b.settled) continue;
        if (a.fadeMode === 'removing' || b.fadeMode === 'removing') continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy) || 1;
        const minD = a.radius + b.radius + 6;
        if (dist < minD) {
          const nx = dx / dist, ny = dy / dist;
          const overlap = (minD - dist) * 0.5;
          if (!a.settled) { a.x -= nx * overlap; a.y -= ny * overlap; }
          if (!b.settled) { b.x += nx * overlap; b.y += ny * overlap; }
          const relVx = b.vx - a.vx, relVy = b.vy - a.vy;
          const sep = relVx * nx + relVy * ny;
          if (sep < 0) {
            const imp = -0.8 * sep;
            if (!a.settled) { a.vx -= imp * nx; a.vy -= imp * ny; }
            if (!b.settled) { b.vx += imp * nx; b.vy += imp * ny; }
          }
        }
      }
    }

    return anyMoving;
  }

  function drawLockBadge(x, y, size) {
    const s = Math.max(8, size);
    const half = s * 0.5;
    dCtx.save();
    // Hard 0-blur drop shadow
    dCtx.fillStyle = '#38145c';
    dCtx.fillRect(x - half + 2, y - half + 2, s, s);
    // Cream badge square
    dCtx.fillStyle = '#f6efdc';
    dCtx.strokeStyle = '#38145c';
    dCtx.lineWidth = 1.6;
    dCtx.fillRect(x - half, y - half, s, s);
    dCtx.strokeRect(x - half, y - half, s, s);
    // Geometric padlock icon (no emoji)
    const bodyW = s * 0.52;
    const bodyH = s * 0.36;
    const bodyX = x - bodyW / 2;
    const bodyY = y - s * 0.04;
    dCtx.fillStyle = '#38145c';
    dCtx.fillRect(bodyX, bodyY, bodyW, bodyH);
    dCtx.beginPath();
    dCtx.arc(x, bodyY, bodyW * 0.34, Math.PI, 0, false);
    dCtx.strokeStyle = '#38145c';
    dCtx.lineWidth = Math.max(1.3, s * 0.12);
    dCtx.stroke();
    dCtx.restore();
  }

  function renderDice() {
    const ctx = getTabletopProjectionContext();
    const { viewW, viewH, tf, tScale, tiltRad, bearRad } = ctx;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const targetW = Math.round(viewW * dpr);
    const targetH = Math.round(viewH * dpr);
    if (diceCanvas.width !== targetW || diceCanvas.height !== targetH) {
      diceCanvas.width = targetW;
      diceCanvas.height = targetH;
    }

    diceCanvas.style.opacity = tf.activeLiftedItem ? '0.25' : '1';
    if (tf.activeLiftedItem) {
      if (dragState) finishDieDrag(null, true);
      if (popupOpen || selectedDieIds.size > 0) closeDieActionPopup(true);
    }

    dCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dCtx.clearRect(0, 0, viewW, viewH);

    const nowMs = performance.now();
    let prunedAny = false;
    activeDice = activeDice.filter(d => {
      syncDieFadePause(d, nowMs);
      const op = computeDieOpacity(d, nowMs);
      d.opacity = op;
      if (op <= 0.005) {
        selectedDieIds.delete(d.id);
        prunedAny = true;
        return false;
      }
      return true;
    });

    if (prunedAny && popupOpen) {
      if (pruneAndExpandSelection().length === 0) closeDieActionPopup(false);
      else openOrUpdateDieActionPopup();
    }

    if (activeDice.length === 0) {
      if (popupOpen) closeDieActionPopup(false);
      return;
    }

    // Sort by height so higher dice render on top
    const sorted = activeDice.slice().sort((a, b) => (a.z - b.z) || (Number(!!a.locked) - Number(!!b.locked)));
    const rotZ = qFromAxisAngle([0, 0, 1], (host.getCurrentViewRotation() * Math.PI) / 180);
    const qBear = qFromAxisAngle([0, 0, 1], bearRad);
    const qTilt = qFromAxisAngle([1, 0, 0], tiltRad);
    const qCam = qMul(qTilt, qBear);

    const dieBalloons = [];
    const critFxItems = [];
    const rollGroups = new Map();
    const projectedById = new Map();

    // Pre-project selected d% pairs to draw dashed pair connector beneath dice
    const selectedPairPoints = new Map();
    sorted.forEach(d => {
      const p = projectWorldPoint(d.x, d.y, d.radius, ctx);
      projectedById.set(d.id, p);
      if (d.pairId && selectedDieIds.has(d.id)) {
        if (!selectedPairPoints.has(d.pairId)) selectedPairPoints.set(d.pairId, []);
        selectedPairPoints.get(d.pairId).push(p);
      }
    });

    selectedPairPoints.forEach(pts => {
      if (pts.length >= 2) {
        dCtx.save();
        dCtx.beginPath();
        dCtx.setLineDash([6, 4]);
        dCtx.moveTo(pts[0].sx, pts[0].sy);
        dCtx.lineTo(pts[1].sx, pts[1].sy);
        dCtx.strokeStyle = USER_COLOR;
        dCtx.lineWidth = 2;
        dCtx.stroke();
        dCtx.restore();
      }
    });

    sorted.forEach(d => {
      const proj = projectedById.get(d.id);
      const { sx, sy, screenRadius } = proj;
      const isOnScreen = (sx + screenRadius >= 0 && sx - screenRadius <= viewW && sy + screenRadius >= 0 && sy - screenRadius <= viewH);

      if (d.settled && d.result != null && d.fadeMode !== 'removing') {
        if (isOnScreen) {
          dieBalloons.push({ d, sx, sy, screenRadius });
        }
        critFxItems.push({ d, sx, sy, screenRadius, isOnScreen });
        if (d.rollId) {
          let g = rollGroups.get(d.rollId);
          if (!g) {
            g = {
              rollId: d.rollId,
              expr: d.rollExpr,
              total: d.rollTotal,
              detail: d.rollDetail,
              userName: d.rollUserName,
              reason: d.rollReason,
              specCount: d.rollSpecCount || 1,
              count: 0,
              anyOnScreen: false
            };
            rollGroups.set(d.rollId, g);
          }
          g.count += 1;
          if (isOnScreen) g.anyOnScreen = true;
        }
      }

      // Frustum cull off-screen dice mesh drawing
      if (sx < -screenRadius * 2.5 || sx > viewW + screenRadius * 2.5 || sy < -screenRadius * 2.5 || sy > viewH + screenRadius * 2.5) {
        return;
      }

      const dieAlpha = d.opacity != null ? d.opacity : 1;

      dCtx.save();
      dCtx.globalAlpha = dieAlpha;

      const qView = qMul(qCam, qMul(rotZ, d.q));
      const scale = screenRadius * (1 + d.z * 0.0014);
      const shadowOffset = (8 + d.z * 0.22) * tScale;

      // Transform vertices once for both silhouette shadow and polyhedral faces
      const tVerts = d.mesh.verts.map(v => qRotateVec(qView, v));

      // 1. Polygonal Silhouette Hard Drop Shadow (0 blur, matches live 3D shape)
      const sPts = tVerts.map(v => ({
        x: sx + shadowOffset + v[0] * screenRadius,
        y: sy + shadowOffset + v[1] * screenRadius
      })).sort((a, b) => (a.x - b.x) || (a.y - b.y));
      const lower = [];
      for (const p of sPts) {
        while (lower.length >= 2) {
          const a = lower[lower.length - 2], b = lower[lower.length - 1];
          if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) <= 0) lower.pop();
          else break;
        }
        lower.push(p);
      }
      const upper = [];
      for (let i = sPts.length - 1; i >= 0; i--) {
        const p = sPts[i];
        while (upper.length >= 2) {
          const a = upper[upper.length - 2], b = upper[upper.length - 1];
          if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) <= 0) upper.pop();
          else break;
        }
        upper.push(p);
      }
      const hull = lower.slice(0, -1).concat(upper.slice(0, -1));
      if (hull.length >= 3) {
        dCtx.save();
        dCtx.beginPath();
        hull.forEach((p, hi) => {
          if (hi === 0) dCtx.moveTo(p.x, p.y);
          else dCtx.lineTo(p.x, p.y);
        });
        dCtx.closePath();
        dCtx.fillStyle = selectedDieIds.has(d.id) ? 'rgba(158, 42, 21, 0.36)' : 'rgba(56, 20, 92, 0.32)';
        dCtx.fill();
        dCtx.restore();
      }

      // Selection dashed ring (below faces) — unselected locked dice render clean without a ring
      if (selectedDieIds.has(d.id) && d.fadeMode !== 'removing') {
        dCtx.save();
        dCtx.beginPath();
        dCtx.setLineDash([6, 4]);
        dCtx.arc(sx, sy, screenRadius * 1.24, 0, Math.PI * 2);
        dCtx.strokeStyle = USER_COLOR;
        dCtx.lineWidth = Math.max(2, 2.5 * tScale);
        dCtx.stroke();
        dCtx.restore();
      }

      // 2. Sort back-to-front faces
      const faceList = [];

      d.mesh.faces.forEach((f, idx) => {
        const tn = qRotateVec(qView, f.normal);
        if (tn[2] <= 0.02) return; // Backface cull
        const avgZ = f.verts.reduce((acc, vi) => acc + tVerts[vi][2], 0) / f.verts.length;
        faceList.push({ f, idx, tn, avgZ });
      });

      faceList.sort((a, b) => a.avgZ - b.avgZ);

      let drewWinningLabel = false;
      faceList.forEach(({ f, idx, tn }) => {
        const pts = f.verts.map(vi => ({
          x: sx + tVerts[vi][0] * scale,
          y: sy + tVerts[vi][1] * scale
        }));

        dCtx.beginPath();
        pts.forEach((p, pi) => {
          if (pi === 0) dCtx.moveTo(p.x, p.y);
          else dCtx.lineTo(p.x, p.y);
        });
        dCtx.closePath();

        const isWinningFace = (idx === d.targetFaceIdx);
        if (d.settled && isWinningFace) {
          dCtx.fillStyle = '#fff9eb';
        } else {
          const shade = Math.round(236 + tn[2] * 18);
          dCtx.fillStyle = `rgb(${shade}, ${Math.round(shade * 0.96)}, ${Math.round(shade * 0.87)})`;
        }
        dCtx.fill();

        dCtx.strokeStyle = (d.settled && isWinningFace) ? d.color : '#38145c';
        dCtx.lineWidth = ((d.settled && isWinningFace) ? 2.4 : 1.5) * Math.max(0.75, tScale);
        dCtx.lineJoin = 'round';
        dCtx.stroke();

        // Draw crisp numeral only on faces near the top (e.g. top 4 on d20; d4 excluded)
        const minNormalZ = (d.dieType === 'd4') ? 0.20 : 0.68;
        if (f.label && tn[2] > minNormalZ) {
          const tc = qRotateVec(qView, f.center);
          const lx = sx + tc[0] * scale;
          const ly = sy + tc[1] * scale;
          const baseFontSize = d.dieType === 'd50' ? 14 : (d.dieType === 'd24' || d.dieType === 'd30' ? 14 : 16);
          const fontSize = Math.max(8, baseFontSize * tScale);
          dCtx.save();
          dCtx.font = `700 ${fontSize}px "IBM Plex Mono", monospace`;
          dCtx.textAlign = 'center';
          dCtx.textBaseline = 'middle';
          dCtx.fillStyle = (d.settled && isWinningFace) ? d.color : '#38145c';
          dCtx.fillText(f.label, lx, ly + 0.5 * tScale);
          dCtx.restore();
          if (d.settled && isWinningFace) drewWinningLabel = true;
        }
      });

      if (d.settled && !drewWinningLabel && d.result != null) {
        const baseFontSize = d.dieType === 'd50' ? 14 : (d.dieType === 'd24' || d.dieType === 'd30' ? 14 : 16);
        const fontSize = Math.max(8, baseFontSize * tScale);
        dCtx.save();
        dCtx.font = `700 ${fontSize}px "IBM Plex Mono", monospace`;
        dCtx.textAlign = 'center';
        dCtx.textBaseline = 'middle';
        dCtx.fillStyle = d.color;
        dCtx.fillText(String(d.result), sx, sy + 0.5 * tScale);
        dCtx.restore();
      }

      // Geometric lock badge on locked dice (only shown while selected)
      if (d.locked && selectedDieIds.has(d.id) && d.fadeMode !== 'removing') {
        const badgeSize = Math.max(12, Math.min(20, screenRadius * 0.48));
        drawLockBadge(sx + screenRadius * 0.72, sy + screenRadius * 0.72, badgeSize);
      }

      dCtx.restore();
    });

    // Draw drag-reroll aim indicator or manual dial pointer when dragging unlocked dice
    if (dragState && dragState.isDragging && dragState.kind === 'unlocked') {
      const rect = tabletop.getBoundingClientRect();
      const sx1 = dragState.curClientX - rect.left;
      const sy1 = dragState.curClientY - rect.top;
      if (dragState.mode === 'dial' && dragState.dialInfo) {
        const cx = dragState.dialInfo.centerX;
        const cy = dragState.dialInfo.centerY;
        dCtx.save();
        dCtx.beginPath();
        dCtx.arc(cx, cy, dragState.dialInfo.dialRadius, 0, Math.PI * 2);
        dCtx.strokeStyle = 'rgba(158, 42, 21, 0.35)';
        dCtx.lineWidth = 2;
        dCtx.stroke();
        dCtx.beginPath();
        dCtx.moveTo(cx, cy);
        dCtx.lineTo(sx1, sy1);
        dCtx.strokeStyle = USER_COLOR;
        dCtx.lineWidth = 3;
        dCtx.lineCap = 'round';
        dCtx.stroke();
        dCtx.beginPath();
        dCtx.arc(sx1, sy1, 5, 0, Math.PI * 2);
        dCtx.fillStyle = USER_COLOR;
        dCtx.fill();
        dCtx.restore();
      } else {
        const sx0 = dragState.startClientX - rect.left;
        const sy0 = dragState.startClientY - rect.top;
        dCtx.save();
        dCtx.beginPath();
        dCtx.setLineDash([5, 4]);
        dCtx.moveTo(sx0, sy0);
        dCtx.lineTo(sx1, sy1);
        dCtx.strokeStyle = USER_COLOR;
        dCtx.lineWidth = 2;
        dCtx.stroke();
        dCtx.restore();
      }
    }

    // 3. Comic/Zine Word Balloons (big, bold, hold 1.8s then fade away over 1.2s)
    const BALLOON_HOLD_MS = 1800;
    const BALLOON_FADE_MS = 1200;
    const BALLOON_TOTAL_MS = BALLOON_HOLD_MS + BALLOON_FADE_MS;

    function drawWordBalloon(anchorX, anchorY, text, opts) {
      const alpha = opts.alpha != null ? opts.alpha : 1;
      if (alpha <= 0.01) return;
      const fontSize = opts.fontSize || 26;
      const padX = opts.padX || 14;
      const padY = opts.padY || 8;
      const tailH = opts.tailH || 12;
      const tailW = opts.tailW || 14;
      const shadowOff = opts.shadowOff || 5;
      const fill = opts.fill || '#f6efdc';
      const textColor = opts.textColor || '#38145c';

      dCtx.save();
      dCtx.globalAlpha = alpha;
      dCtx.font = `700 ${fontSize}px "IBM Plex Mono", monospace`;
      const textW = dCtx.measureText(text).width;
      const boxW = Math.max(46, Math.ceil(textW + padX * 2));
      const boxH = Math.ceil(fontSize + padY * 2);

      let bx = Math.round(anchorX - boxW / 2);
      let by = Math.round(anchorY - tailH - boxH);
      bx = Math.max(8, Math.min(viewW - boxW - 8, bx));
      by = Math.max(8, Math.min(viewH - boxH - tailH - 8, by));

      const tipX = Math.max(bx + 12, Math.min(bx + boxW - 12, Math.round(anchorX)));
      const tailLeft = Math.max(bx + 6, tipX - Math.round(tailW / 2));
      const tailRight = Math.min(bx + boxW - 6, tailLeft + tailW);
      const tipY = by + boxH + tailH;

      function traceBalloon(ox, oy) {
        dCtx.beginPath();
        dCtx.moveTo(bx + ox, by + oy);
        dCtx.lineTo(bx + boxW + ox, by + oy);
        dCtx.lineTo(bx + boxW + ox, by + boxH + oy);
        dCtx.lineTo(tailRight + ox, by + boxH + oy);
        dCtx.lineTo(tipX + ox, tipY + oy);
        dCtx.lineTo(tailLeft + ox, by + boxH + oy);
        dCtx.lineTo(bx + ox, by + boxH + oy);
        dCtx.closePath();
      }

      // Hard drop shadow (0 blur, 0 blend)
      traceBalloon(shadowOff, shadowOff);
      dCtx.fillStyle = '#38145c';
      dCtx.fill();

      // Balloon body + seamless tail
      traceBalloon(0, 0);
      dCtx.fillStyle = fill;
      dCtx.fill();
      dCtx.strokeStyle = '#38145c';
      dCtx.lineWidth = 2.5;
      dCtx.lineJoin = 'miter';
      dCtx.stroke();

      // Numeral / roll text
      dCtx.fillStyle = textColor;
      dCtx.textAlign = 'center';
      dCtx.textBaseline = 'middle';
      dCtx.fillText(text, bx + boxW / 2, by + boxH / 2 + 1);
      dCtx.restore();
    }

    const CRIT_DIE_MAX = { d16: 16, d20: 20, d24: 24 };

    function traceSkullPath(ctx, r) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.56, r * 0.42);
      ctx.lineTo(-r * 0.52, r * 0.88);
      ctx.lineTo(r * 0.52, r * 0.88);
      ctx.lineTo(r * 0.56, r * 0.42);
      ctx.bezierCurveTo(r * 0.92, r * 0.25, r * 0.98, -r * 0.18, r * 0.84, -r * 0.58);
      ctx.bezierCurveTo(r * 0.68, -r * 1.02, -r * 0.68, -r * 1.02, -r * 0.84, -r * 0.58);
      ctx.bezierCurveTo(-r * 0.98, -r * 0.18, -r * 0.92, r * 0.25, -r * 0.56, r * 0.42);
      ctx.closePath();
    }

    function drawCritSkull(x, y, size, alpha, elapsed) {
      if (alpha <= 0.01) return;
      const spring = elapsed < 240
        ? 0.2 + 0.98 * (1 - Math.pow(1 - elapsed / 240, 3))
        : elapsed < 420
          ? 1.18 - 0.18 * ((elapsed - 240) / 180)
          : 1;
      const rattle = Math.sin(elapsed * 0.026) * 0.14 * Math.max(0, 1 - elapsed / 1200);
      const r = size * 0.5;

      dCtx.save();
      dCtx.globalAlpha = alpha;
      dCtx.translate(x, y);
      dCtx.rotate(rattle);
      dCtx.scale(spring, spring);

      // Hard drop shadow (zero blur)
      dCtx.save();
      dCtx.translate(4, 4);
      traceSkullPath(dCtx, r);
      dCtx.fillStyle = '#38145c';
      dCtx.fill();
      dCtx.restore();

      // Cream cranium & jaw
      traceSkullPath(dCtx, r);
      dCtx.fillStyle = '#f6efdc';
      dCtx.fill();
      dCtx.strokeStyle = '#38145c';
      dCtx.lineWidth = 2.4;
      dCtx.lineJoin = 'round';
      dCtx.stroke();

      // Eye sockets
      dCtx.fillStyle = '#38145c';
      dCtx.beginPath();
      dCtx.ellipse(-r * 0.34, -r * 0.1, r * 0.21, r * 0.24, -0.15, 0, Math.PI * 2);
      dCtx.ellipse(r * 0.34, -r * 0.1, r * 0.21, r * 0.24, 0.15, 0, Math.PI * 2);
      dCtx.fill();

      // Nasal cavity
      dCtx.beginPath();
      dCtx.moveTo(0, r * 0.06);
      dCtx.lineTo(r * 0.13, r * 0.32);
      dCtx.lineTo(-r * 0.13, r * 0.32);
      dCtx.closePath();
      dCtx.fill();

      // Teeth notches
      dCtx.strokeStyle = '#38145c';
      dCtx.lineWidth = 2;
      [-0.26, 0, 0.26].forEach(tx => {
        dCtx.beginPath();
        dCtx.moveTo(r * tx, r * 0.54);
        dCtx.lineTo(r * tx, r * 0.88);
        dCtx.stroke();
      });
      dCtx.restore();
    }

    function traceHeartPath(ctx, r) {
      ctx.beginPath();
      ctx.moveTo(0, r * 0.92);
      ctx.bezierCurveTo(-r * 1.18, r * 0.22, -r * 1.12, -r * 0.92, -r * 0.44, -r * 0.92);
      ctx.bezierCurveTo(-r * 0.14, -r * 0.92, 0, -r * 0.62, 0, -r * 0.46);
      ctx.bezierCurveTo(0, -r * 0.62, r * 0.14, -r * 0.92, r * 0.44, -r * 0.92);
      ctx.bezierCurveTo(r * 1.12, -r * 0.92, r * 1.18, r * 0.22, 0, r * 0.92);
      ctx.closePath();
    }

    function drawCritHeartEye(x, y, size, alpha, elapsed) {
      if (alpha <= 0.01) return;
      const spring = elapsed < 240
        ? 0.2 + 1.0 * (1 - Math.pow(1 - elapsed / 240, 3))
        : elapsed < 420
          ? 1.2 - 0.2 * ((elapsed - 240) / 180)
          : 1 + 0.05 * Math.sin(elapsed * 0.012);
      const r = size * 0.52;

      dCtx.save();
      dCtx.globalAlpha = alpha;
      dCtx.translate(x, y);
      dCtx.scale(spring, spring);

      // Brief burst rays on pop-out
      if (elapsed < 750) {
        const rayT = elapsed / 750;
        dCtx.save();
        dCtx.globalAlpha = alpha * (1 - rayT) * 0.85;
        dCtx.strokeStyle = '#38145c';
        dCtx.lineWidth = 2;
        for (let i = 0; i < 8; i++) {
          const ang = (i * Math.PI) / 4 + 0.2;
          const inner = r * (1.08 + rayT * 0.28);
          const outer = r * (1.36 + rayT * 0.55);
          dCtx.beginPath();
          dCtx.moveTo(Math.cos(ang) * inner, Math.sin(ang) * inner);
          dCtx.lineTo(Math.cos(ang) * outer, Math.sin(ang) * outer);
          dCtx.stroke();
        }
        dCtx.restore();
      }

      // Hard drop shadow (zero blur)
      dCtx.save();
      dCtx.translate(4, 4);
      traceHeartPath(dCtx, r);
      dCtx.fillStyle = '#38145c';
      dCtx.fill();
      dCtx.restore();

      // Heart body
      traceHeartPath(dCtx, r);
      dCtx.fillStyle = '#d9384a';
      dCtx.fill();
      dCtx.strokeStyle = '#38145c';
      dCtx.lineWidth = 2.4;
      dCtx.lineJoin = 'round';
      dCtx.stroke();

      // Almond eye centered in the heart
      const ey = -r * 0.04;
      const ew = r * 0.56;
      const eh = r * 0.34;
      dCtx.beginPath();
      dCtx.moveTo(-ew, ey);
      dCtx.quadraticCurveTo(0, ey - eh * 1.45, ew, ey);
      dCtx.quadraticCurveTo(0, ey + eh * 1.45, -ew, ey);
      dCtx.closePath();
      dCtx.fillStyle = '#f6efdc';
      dCtx.fill();
      dCtx.strokeStyle = '#38145c';
      dCtx.lineWidth = 2;
      dCtx.stroke();

      // Iris & pupil
      dCtx.beginPath();
      dCtx.arc(0, ey, r * 0.21, 0, Math.PI * 2);
      dCtx.fillStyle = '#e8a735';
      dCtx.fill();
      dCtx.strokeStyle = '#38145c';
      dCtx.lineWidth = 1.6;
      dCtx.stroke();

      dCtx.beginPath();
      dCtx.arc(0, ey, r * 0.1, 0, Math.PI * 2);
      dCtx.fillStyle = '#38145c';
      dCtx.fill();

      dCtx.beginPath();
      dCtx.arc(-r * 0.06, ey - r * 0.06, r * 0.045, 0, Math.PI * 2);
      dCtx.fillStyle = '#f6efdc';
      dCtx.fill();
      dCtx.restore();
    }

    // Per-die word balloons (only for on-screen settled dice)
    dieBalloons.forEach(({ d, sx, sy, screenRadius }) => {
      if (!d.settledAt) d.settledAt = nowMs;
      const elapsed = nowMs - d.settledAt;
      if (elapsed >= BALLOON_TOTAL_MS) return;
      const fadeT = elapsed <= BALLOON_HOLD_MS ? 0 : Math.min(1, (elapsed - BALLOON_HOLD_MS) / BALLOON_FADE_MS);
      const alpha = (1 - fadeT * fadeT) * (d.opacity != null ? d.opacity : 1);
      const liftY = fadeT * 16;
      drawWordBalloon(sx, sy - screenRadius - 6 - liftY, String(d.result), {
        fontSize: 26,
        padX: 14,
        padY: 8,
        tailH: 12,
        tailW: 14,
        shadowOff: 5,
        fill: '#f6efdc',
        textColor: d.color || '#38145c',
        alpha
      });
    });

    // Single d16 / d20 / d24 fumble (1 -> skull) or crit (max -> heart with eye)
    // Shows above die when on-screen, or clamped near the screen edge toward the die when off-screen
    critFxItems.forEach(({ d, sx, sy, screenRadius, isOnScreen }) => {
      const maxFace = CRIT_DIE_MAX[d.dieType];
      const numRes = Number(d.result);
      if ((d.rollSpecCount || 1) !== 1 || !maxFace || (numRes !== 1 && numRes !== maxFace)) return;
      if (!d.settledAt) d.settledAt = nowMs;
      const elapsed = nowMs - d.settledAt;
      const CRIT_TOTAL_MS = 2700;
      if (elapsed >= CRIT_TOTAL_MS) return;

      const riseT = Math.min(1, elapsed / 340);
      const riseEase = 1 - Math.pow(1 - riseT, 3);
      const driftY = (elapsed / CRIT_TOTAL_MS) * 18;
      const fxFade = elapsed <= 2050 ? 1 : Math.max(0, 1 - (elapsed - 2050) / 650);
      const fxAlpha = fxFade * fxFade * (d.opacity != null ? d.opacity : 1);
      const fxSize = Math.max(40, Math.min(60, screenRadius * 1.25));

      let fxX = sx;
      let fxY = sy - (screenRadius + 76) * riseEase - driftY;
      const margin = 52;
      if (!isOnScreen) {
        const cx = viewW / 2;
        const cy = viewH / 2;
        const dx = sx - cx;
        const dy = sy - cy;
        const maxRx = Math.max(20, cx - margin);
        const maxRy = Math.max(20, cy - margin);
        const tEdge = Math.min(
          Math.abs(dx) > 0.001 ? maxRx / Math.abs(dx) : Infinity,
          Math.abs(dy) > 0.001 ? maxRy / Math.abs(dy) : Infinity
        );
        fxX = Number.isFinite(tEdge) ? (cx + dx * tEdge) : Math.max(margin, Math.min(viewW - margin, sx));
        fxY = Number.isFinite(tEdge) ? (cy + dy * tEdge) : Math.max(margin, Math.min(viewH - margin, sy));
        // Slight inward pop from the edge
        const len = Math.hypot(dx, dy) || 1;
        fxX -= (dx / len) * (1 - riseEase) * 20;
        fxY -= (dy / len) * (1 - riseEase) * 20;
      } else {
        fxX = Math.max(margin, Math.min(viewW - margin, fxX));
        fxY = Math.max(margin, Math.min(viewH - margin, fxY));
      }

      if (numRes === 1) {
        drawCritSkull(fxX, fxY, fxSize, fxAlpha, elapsed);
      } else {
        drawCritHeartEye(fxX, fxY, fxSize, fxAlpha, elapsed);
      }
    });

    // Trigger DCC Video-Game Roll Total HUD once all dice in a roll settle
    rollGroups.forEach(g => {
      if (g.count >= g.specCount && !shownHudRollIds.has(g.rollId)) {
        shownHudRollIds.add(g.rollId);
        if (shownHudRollIds.size > 40) {
          const first = shownHudRollIds.values().next().value;
          shownHudRollIds.delete(first);
        }
        showDiceTotalHud(g);
      }
    });

    // Keep popup anchored during pan/zoom/rotation
    if (popupOpen) positionDieActionPopup();
    if (window.refreshMinimap) window.refreshMinimap();
  }
  window.redrawTableDice = renderDice;

  function scheduleFadeWakeup() {
    if (fadeWakeTimer) {
      clearTimeout(fadeWakeTimer);
      fadeWakeTimer = null;
    }
    if (animFrameId) return;
    const nowMs = performance.now();
    let minDelay = Infinity;
    activeDice.forEach(d => {
      if (d.fadeMode === 'removing') {
        minDelay = 0;
        return;
      }
      if (!d.settled || isDieFadePaused(d)) return;
      const elapsed = getDieFadeElapsed(d, nowMs);
      if (elapsed >= DIE_HOLD_MS - 40) {
        minDelay = 0;
      } else {
        minDelay = Math.min(minDelay, DIE_HOLD_MS - elapsed);
      }
    });
    if (minDelay === 0) {
      startDiceLoop();
    } else if (Number.isFinite(minDelay)) {
      fadeWakeTimer = setTimeout(() => {
        fadeWakeTimer = null;
        startDiceLoop();
      }, Math.max(30, Math.round(minDelay)));
    }
  }

  function startDiceLoop() {
    if (fadeWakeTimer) {
      clearTimeout(fadeWakeTimer);
      fadeWakeTimer = null;
    }
    if (animFrameId) return;
    lastFrameTs = performance.now();
    function tick(now) {
      const dt = Math.min(0.033, Math.max(0.004, (now - lastFrameTs) / 1000));
      lastFrameTs = now;
      const moving = stepPhysics(dt);
      renderDice();
      const hasFadingBalloons = activeDice.some(d => d.settled && d.settledAt && (now - d.settledAt) < 3100);
      const hasActiveFade = activeDice.some(d => {
        if (d.fadeMode === 'removing') return true;
        if (!d.settled || isDieFadePaused(d)) return false;
        return getDieFadeElapsed(d, now) >= DIE_HOLD_MS - 50;
      });
      if (moving || hasFadingBalloons || hasActiveFade) {
        animFrameId = requestAnimationFrame(tick);
      } else {
        animFrameId = null;
        scheduleFadeWakeup();
      }
    }
    animFrameId = requestAnimationFrame(tick);
  }

  function secureRandInt(max) {
    if (window.crypto && window.crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  }

  const SUPPORTED_DICE = new Set([2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 20, 24, 30, 50, 100]);

  let diceAudioCtx = null;
  async function playDieRollSound(delayMs = 0) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!diceAudioCtx) diceAudioCtx = new AudioCtx();
      if (diceAudioCtx.state === 'suspended') await diceAudioCtx.resume();
      const start = diceAudioCtx.currentTime + (delayMs / 1000);
      // 4 quick wooden/plastic clacks decaying in volume
      const hits = [0, 0.055 + Math.random() * 0.02, 0.13 + Math.random() * 0.03, 0.22 + Math.random() * 0.04];
      hits.forEach((offset, idx) => {
        const t = start + offset;
        const osc = diceAudioCtx.createOscillator();
        const gain = diceAudioCtx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(280 + Math.random() * 200, t);
        osc.frequency.exponentialRampToValueAtTime(85 + Math.random() * 40, t + 0.045);
        const vol = 0.38 * Math.pow(0.68, idx);
        gain.gain.setValueAtTime(vol, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        osc.connect(gain);
        gain.connect(diceAudioCtx.destination);
        osc.start(t);
        osc.stop(t + 0.055);
      });
    } catch (_) {}
  }

  function launchRollOnTable(rollData, isLocal = true) {
    if (!rollData || !Array.isArray(rollData.diceSpecs) || rollData.diceSpecs.length === 0) return;
    const boundedSpecs = rollData.diceSpecs.slice(0, 24);
    const nowMs = performance.now();

    // Consume replaced dice atomically (used by single/multi drag-reroll & popup reroll)
    if (Array.isArray(rollData.replaceDieIds) && rollData.replaceDieIds.length > 0) {
      const replaceSet = new Set(rollData.replaceDieIds);
      replaceSet.forEach(id => markDieRemoved(id, nowMs));
      if (dragState && Array.from(dragState.dieIds).some(id => replaceSet.has(id))) {
        finishDieDrag(null, true);
      }
      activeDice = activeDice.filter(d => !replaceSet.has(d.id));
      replaceSet.forEach(id => selectedDieIds.delete(id));
      if (popupOpen) {
        if (pruneAndExpandSelection().length === 0) closeDieActionPopup(false);
        else openOrUpdateDieActionPopup();
      }
    }

    // Trim only idle unlocked dice if clutter exceeds 16; NEVER evict locked, selected, dragged, or half-pairs
    const protectedIds = new Set(selectedDieIds);
    if (dragState) dragState.dieIds.forEach(id => protectedIds.add(id));
    const evictable = activeDice.filter(d => !d.locked && !protectedIds.has(d.id));
    if (evictable.length > 16) {
      const keepSet = new Set(evictable.slice(-8).map(d => d.id));
      // Keep complete d% pairs intact
      evictable.forEach(d => {
        if (d.pairId && keepSet.has(d.id)) {
          evictable.forEach(p => { if (p.pairId === d.pairId) keepSet.add(p.id); });
        }
      });
      activeDice = activeDice.filter(d => d.locked || protectedIds.has(d.id) || keepSet.has(d.id));
    }

    const seatObj = ALL_SEATS_MAP.get(rollData.seatId) || PLAYER_SEATS[0];
    // Spawn slightly inside the roller's edge of the 3000x3000 table
    const inward = rotatePointCW(1500, 2800, 1500, 1500, (360 - seatObj.theta) % 360);
    const originWx = Math.max(120, Math.min(2880, inward.x));
    const originWy = Math.max(120, Math.min(2880, inward.y));
    // Aim toward the center of the roller's side of the table
    const aim = rotatePointCW(1500, 2240, 1500, 1500, (360 - seatObj.theta) % 360);
    const rollMeta = {
      rollId: rollData.rollId || `roll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      expr: rollData.expr || '',
      total: rollData.total,
      detail: rollData.detail || '',
      userName: rollData.userName || '',
      reason: rollData.reason || '',
      specCount: boundedSpecs.length
    };

    const immediateSpawn = !!rollData.immediateSpawn;
    boundedSpecs.forEach((spec, i) => {
      const staggerMs = (immediateSpawn || i === 0) ? 0 : (i * 60 + Math.floor(Math.random() * 45));
      const spawnOne = () => {
        if (spec.dieId && (isDieRecentlyRemoved(spec.dieId) || activeDice.some(d => d.id === spec.dieId))) {
          return;
        }
        activeDice.push(spawnPhysicalDie(spec, originWx, originWy, aim.x, aim.y, rollData.color, i, rollMeta));
        playDieRollSound(0);
        startDiceLoop();
      };
      if (staggerMs === 0) {
        spawnOne();
      } else {
        const timerId = setTimeout(() => {
          pendingSpawnTimers.delete(timerId);
          spawnOne();
        }, staggerMs);
        pendingSpawnTimers.add(timerId);
      }
    });

    // Log to Action Feed
    const feed = document.getElementById('feed');
    if (feed) {
      const entry = document.createElement('div');
      entry.className = 'feed-entry roll-entry';
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      entry.innerHTML = `<span class="timestamp">[${timeStr}]</span> <span class="content"><strong>${escapeHtml(rollData.userName)}:</strong> rolled <strong>${escapeHtml(rollData.expr)}</strong> → <strong>${escapeHtml(String(rollData.total != null ? rollData.total : ''))}</strong> <span style="color:var(--mimeo-violet-dim);">(${escapeHtml(rollData.detail)})</span>${rollData.reason ? ` <em>for ${escapeHtml(rollData.reason)}</em>` : ''}</span>`;
      feed.appendChild(entry);
      feed.scrollTop = feed.scrollHeight;
      if (window.saveLocalFeedSnapshot) window.saveLocalFeedSnapshot();
    }

    if (isLocal && window.broadcastP2PDiceRoll) {
      window.broadcastP2PDiceRoll(rollData);
    }
  }

  function rerollSelectedDice(targetDice, opts = {}) {
    if (!Array.isArray(targetDice) || targetDice.length === 0) return;
    const replaceDieIds = targetDice.map(d => d.id);
    const diceSpecs = [];
    const rawValues = [];
    const typeCounts = new Map();
    const seenPairs = new Set();

    const baseVx = Number.isFinite(opts.vx) ? opts.vx : null;
    const baseVy = Number.isFinite(opts.vy) ? opts.vy : null;

    function computeLaunchVel(idx) {
      if (baseVx != null && baseVy != null) {
        const jitterAngle = (idx === 0 ? 0 : ((idx % 2 === 0 ? 1 : -1) * 0.14 * Math.ceil(idx / 2)));
        const c = Math.cos(jitterAngle), s = Math.sin(jitterAngle);
        return {
          vx: Math.round((baseVx * c - baseVy * s) * 10) / 10,
          vy: Math.round((baseVx * s + baseVy * c) * 10) / 10
        };
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = 320 + Math.random() * 160;
      return {
        vx: Math.round(Math.cos(angle) * speed * 10) / 10,
        vy: Math.round(Math.sin(angle) * speed * 10) / 10
      };
    }

    let launchIdx = 0;
    targetDice.forEach(d => {
      if (d.pairId && (d.dieType === 'd10_tens' || d.dieType === 'd10_units')) {
        if (seenPairs.has(d.pairId)) return;
        seenPairs.add(d.pairId);
        const pairMembers = targetDice.filter(x => x.pairId === d.pairId);
        const tensOrig = pairMembers.find(x => x.dieType === 'd10_tens') || d;
        const unitsOrig = pairMembers.find(x => x.dieType === 'd10_units') || d;
        const tens = secureRandInt(10) * 10;
        const units = secureRandInt(10);
        const val = (tens === 0 && units === 0) ? 100 : (tens + units);
        const newPairId = generatePairId();
        rawValues.push(val);
        typeCounts.set('d%', (typeCounts.get('d%') || 0) + 1);
        const v1 = computeLaunchVel(launchIdx++);
        const v2 = computeLaunchVel(launchIdx++);
        diceSpecs.push({
          dieId: generateDieId(),
          pairId: newPairId,
          seed: generateDieSeed(),
          dieType: 'd10_tens',
          label: String(tens).padStart(2, '0'),
          color: tensOrig.color,
          originWx: tensOrig.x,
          originWy: tensOrig.y,
          vx: v1.vx,
          vy: v1.vy
        });
        diceSpecs.push({
          dieId: generateDieId(),
          pairId: newPairId,
          seed: generateDieSeed(),
          dieType: 'd10_units',
          label: String(units),
          color: unitsOrig.color,
          originWx: unitsOrig.x,
          originWy: unitsOrig.y,
          vx: v2.vx,
          vy: v2.vy
        });
        return;
      }

      // Standard single die (d2..d50)
      const sidesMatch = String(d.dieType).match(/^d(\d+)$/);
      const sides = sidesMatch ? parseInt(sidesMatch[1], 10) : 20;
      const val = secureRandInt(sides) + 1;
      rawValues.push(val);
      typeCounts.set(d.dieType, (typeCounts.get(d.dieType) || 0) + 1);
      const vel = computeLaunchVel(launchIdx++);
      diceSpecs.push({
        dieId: generateDieId(),
        pairId: null,
        seed: generateDieSeed(),
        dieType: d.dieType,
        label: String(val),
        color: d.color,
        originWx: d.x,
        originWy: d.y,
        vx: vel.vx,
        vy: vel.vy
      });
    });

    if (diceSpecs.length === 0) return;

    const exprParts = [];
    typeCounts.forEach((cnt, dt) => {
      exprParts.push(`${cnt}${dt}`);
    });
    const exprLabel = exprParts.join(' + ');
    const sum = rawValues.reduce((a, b) => a + b, 0);
    const detail = rawValues.join(' + ');
    const userName = personHandleInput ? (personHandleInput.value.trim() || 'Player') : 'Player';

    launchRollOnTable({
      rollId: `roll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      expr: exprLabel,
      total: sum,
      detail: detail,
      reason: 'reroll',
      userName: userName,
      seatId: host.getCurrentSeatId(),
      color: targetDice[0].color || USER_COLOR,
      diceSpecs: diceSpecs,
      replaceDieIds: replaceDieIds,
      immediateSpawn: true
    }, true);
  }

  function rollDiceExpression(rawExpr) {
    const clean = rawExpr.trim();
    // Match: optional (/roll|/r|roll), count d (sides|%), optional khN/klN, optional +/- mod, optional "for reason"
    const m = clean.match(/^(?:(?:\/roll|\/r|roll)\s+)?(\d*)d(%|\d+)(?:\s*(kh|kl)(\d+))?(?:\s*([+-]\s*\d+))?(?:\s+(?:for\s+)?(.+))?$/i);
    if (!m) return false;

    const count = Math.min(12, Math.max(1, m[1] ? parseInt(m[1], 10) : 1));
    const isPercent = m[2] === '%' || m[2] === '100';
    const sides = isPercent ? 100 : parseInt(m[2], 10);
    if (!SUPPORTED_DICE.has(sides)) return false;

    const keepMode = m[3] ? m[3].toLowerCase() : null;
    const keepCount = m[4] ? Math.min(count, Math.max(1, parseInt(m[4], 10))) : count;
    const mod = m[5] ? parseInt(m[5].replace(/\s+/g, ''), 10) : 0;
    const reason = m[6] ? m[6].trim() : '';

    const diceSpecs = [];
    const rawValues = [];

    for (let i = 0; i < count; i++) {
      if (isPercent) {
        const tens = secureRandInt(10) * 10; // 0, 10..90
        const units = secureRandInt(10);     // 0..9
        const val = (tens === 0 && units === 0) ? 100 : (tens + units);
        const pairId = generatePairId();
        rawValues.push(val);
        diceSpecs.push({ dieId: generateDieId(), pairId: pairId, seed: generateDieSeed(), dieType: 'd10_tens', label: String(tens).padStart(2, '0') });
        diceSpecs.push({ dieId: generateDieId(), pairId: pairId, seed: generateDieSeed(), dieType: 'd10_units', label: String(units) });
      } else {
        const val = secureRandInt(sides) + 1;
        rawValues.push(val);
        diceSpecs.push({ dieId: generateDieId(), pairId: null, seed: generateDieSeed(), dieType: `d${sides}`, label: String(val) });
      }
    }

    let keptValues = rawValues.slice();
    if (keepMode === 'kh') {
      keptValues = rawValues.slice().sort((a, b) => b - a).slice(0, keepCount);
    } else if (keepMode === 'kl') {
      keptValues = rawValues.slice().sort((a, b) => a - b).slice(0, keepCount);
    }

    const sum = keptValues.reduce((a, b) => a + b, 0) + mod;
    const userName = personHandleInput ? (personHandleInput.value.trim() || 'Player') : 'Player';
    const exprLabel = `${count}d${isPercent ? '%' : sides}${keepMode ? keepMode + keepCount : ''}${mod > 0 ? '+' + mod : (mod < 0 ? String(mod) : '')}`;
    const detail = rawValues.join(' + ') + (mod !== 0 ? (mod > 0 ? ` + ${mod}` : ` - ${Math.abs(mod)}`) : '');

    const dieTint = `hsl(${Math.floor(Math.random() * 360)}, 55%, 42%)`;
    launchRollOnTable({
      rollId: `roll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      expr: exprLabel,
      total: sum,
      detail: detail,
      reason: reason,
      userName: userName,
      seatId: host.getCurrentSeatId(),
      color: dieTint,
      diceSpecs: diceSpecs
    }, true);

    return true;
  }

  function applyDiceLockAction(targetDice, shouldLock, broadcast = true) {
    if (!targetDice || targetDice.length === 0) return;
    const nowMs = performance.now();
    targetDice.forEach(d => {
      recentlyRemovedDieIds.delete(d.id);
      d.locked = !!shouldLock;
      d.fadeMode = 'normal';
      d.removeStartedAt = null;
      d.fadeAccumMs = 0;
      d.fadeResumedAt = shouldLock ? null : nowMs;
    });
    closeDieActionPopup(true);
    scheduleAutoSave();
    if (broadcast && window.broadcastP2PDiceUpdate) {
      window.broadcastP2PDiceUpdate({
        action: shouldLock ? 'lock' : 'unlock',
        dice: targetDice.map(serializeSingleDie)
      });
    }
    renderDice();
    scheduleFadeWakeup();
  }

  function applyDiceRemoveAction(targetDice, broadcast = true) {
    if (!targetDice || targetDice.length === 0) return;
    const nowMs = performance.now();
    const hadLocked = targetDice.some(d => d.locked);
    targetDice.forEach(d => {
      markDieRemoved(d.id, nowMs);
      d.locked = false;
      d.fadeMode = 'removing';
      d.removeStartedAt = nowMs;
      selectedDieIds.delete(d.id);
    });
    closeDieActionPopup(true);
    if (hadLocked) scheduleAutoSave();
    if (broadcast && window.broadcastP2PDiceUpdate) {
      window.broadcastP2PDiceUpdate({
        action: 'remove',
        dice: targetDice.map(d => ({ id: d.id, pairId: d.pairId || null }))
      });
    }
    startDiceLoop();
  }

  // Wire Die Action Popup Buttons
  if (dieActionPopup) {
    dieActionPopup.addEventListener('pointerdown', (e) => e.stopPropagation());
    dieActionPopup.addEventListener('click', (e) => e.stopPropagation());
  }
  if (btnDieLock) {
    btnDieLock.addEventListener('click', (e) => {
      e.stopPropagation();
      applyDiceLockAction(pruneAndExpandSelection(), true, true);
    });
  }
  if (btnDieUnlock) {
    btnDieUnlock.addEventListener('click', (e) => {
      e.stopPropagation();
      applyDiceLockAction(pruneAndExpandSelection(), false, true);
    });
  }
  if (btnDieReroll) {
    btnDieReroll.addEventListener('click', (e) => {
      e.stopPropagation();
      const target = pruneAndExpandSelection().filter(d => !d.locked);
      closeDieActionPopup(true);
      rerollSelectedDice(target, { fromCurrentPositions: true });
    });
  }
  if (btnDieRemove) {
    btnDieRemove.addEventListener('click', (e) => {
      e.stopPropagation();
      applyDiceRemoveAction(pruneAndExpandSelection(), true);
    });
  }

  // Suppress synthetic click / dblclick events on elements underneath #dice-canvas after a die hit
  let suppressDieClickUntil = 0;
  let suppressDieDblClickUntil = 0;
  function armDieClickSuppression() {
    const until = performance.now() + 450;
    suppressDieClickUntil = until;
    suppressDieDblClickUntil = until;
  }
  window.addEventListener('click', (e) => {
    if (performance.now() > suppressDieClickUntil) return;
    if (e.target && e.target.closest && e.target.closest('#die-action-popup, #entity-action-popup, #icon-chooser-backdrop')) return;
    suppressDieClickUntil = 0;
    e.stopImmediatePropagation();
    e.preventDefault();
  }, { capture: true });
  window.addEventListener('dblclick', (e) => {
    if (performance.now() > suppressDieDblClickUntil) return;
    if (e.target && e.target.closest && e.target.closest('#die-action-popup, #entity-action-popup, #icon-chooser-backdrop')) return;
    suppressDieDblClickUntil = 0;
    e.stopImmediatePropagation();
    e.preventDefault();
  }, { capture: true });

  // Tabletop Pointer Capture for Die Click, Shift-Select, Locked Move, and Unlocked Drag-Reroll
  tabletop.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.altKey) return;
    if (e.target.closest('#die-action-popup, #entity-action-popup, #icon-chooser-backdrop, #dice-popover, .folder-tabs-bar, .folder-drawer, .tabletop-ctrl-bar, #minimap-container, #session-lobby-modal, #tabletop-context-menu')) {
      return;
    }
    const ctx = getTabletopProjectionContext();
    if (ctx.tf.activeLiftedItem) return;

    const hitDie = hitTestDieAtClientPoint(e.clientX, e.clientY);
    if (!hitDie) {
      if (popupOpen || selectedDieIds.size > 0) {
        closeDieActionPopup(true);
        renderDice();
      }
      return;
    }

    if (dragState) finishDieDrag(null, true);
    const ctxMenuEl = document.getElementById('tabletop-context-menu');
    if (ctxMenuEl && ctxMenuEl.style.display !== 'none') ctxMenuEl.style.display = 'none';

    armDieClickSuppression();
    e.stopImmediatePropagation();
    e.preventDefault();

    const hitGroup = getLinkedDice(hitDie);
    const nowMs = performance.now();

    if (e.shiftKey) {
      const allInSel = hitGroup.every(d => selectedDieIds.has(d.id));
      if (allInSel) {
        hitGroup.forEach(d => selectedDieIds.delete(d.id));
      } else {
        hitGroup.forEach(d => selectedDieIds.add(d.id));
      }
      syncAllFadePauses(nowMs);
      if (pruneAndExpandSelection().length > 0) {
        openOrUpdateDieActionPopup();
      } else {
        closeDieActionPopup(false);
      }
      renderDice();
      scheduleFadeWakeup();
      return;
    }

    // Non-shift click/drag: preserve multi-selection if clicking an already-selected die
    if (!selectedDieIds.has(hitDie.id)) {
      selectedDieIds.clear();
      hitGroup.forEach(d => selectedDieIds.add(d.id));
    }
    const groupDice = pruneAndExpandSelection();
    syncAllFadePauses(nowMs);
    scheduleFadeWakeup();
    const kind = getSelectionKind(groupDice);

    function getOrderedRollableFaces(die) {
      if (!die || !die.mesh || !Array.isArray(die.mesh.faces)) return [];
      return die.mesh.faces
        .map((face, idx) => ({ idx, face, numVal: parseInt(String(face.label || '').replace(/[^0-9-]/g, ''), 10) }))
        .filter(entry => entry.face && entry.face.rollable)
        .sort((a, b) => {
          const av = Number.isFinite(a.numVal) ? a.numVal : a.idx;
          const bv = Number.isFinite(b.numVal) ? b.numVal : b.idx;
          return av - bv;
        });
    }

    let dialInfo = null;
    if (kind === 'unlocked' && groupDice.length === 1) {
      const singleDie = groupDice[0];
      const ctxProj = getTabletopProjectionContext();
      const proj = projectWorldPoint(singleDie.x, singleDie.y, singleDie.radius, ctxProj);
      const orderedFaces = getOrderedRollableFaces(singleDie);
      if (proj && orderedFaces.length >= 2) {
        const curOrderIdx = Math.max(0, orderedFaces.findIndex(f => f.idx === singleDie.targetFaceIdx || String(f.face.label) === String(singleDie.result)));
        const screenR = Math.max(24, proj.screenRadius || (singleDie.radius * (ctxProj.tScale || 1)));
        dialInfo = {
          die: singleDie,
          centerX: proj.sx,
          centerY: proj.sy,
          dialRadius: Math.max(38, screenR * 1.28),
          orderedFaces,
          origOrderIdx: curOrderIdx,
          origResult: singleDie.result,
          origTargetFaceIdx: singleDie.targetFaceIdx,
          origQ: Array.isArray(singleDie.q) ? singleDie.q.slice(0, 4) : [0, 0, 0, 1],
          origTargetQ: Array.isArray(singleDie.targetQ) ? singleDie.targetQ.slice(0, 4) : [0, 0, 0, 1],
          origManualSet: !!singleDie.manualSet,
          lastAngle: null,
          accumAngle: 0,
          modified: false
        };
      }
    }

    dragState = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      curClientX: e.clientX,
      curClientY: e.clientY,
      startWorld: screenToWorldOnTable(e.clientX, e.clientY),
      kind: kind,
      mode: 'none',
      exitedDialZone: false,
      dialInfo: dialInfo,
      dieIds: new Set(groupDice.map(d => d.id)),
      origPositions: new Map(groupDice.map(d => [d.id, { x: d.x, y: d.y, z: d.z }])),
      samples: [{ x: e.clientX, y: e.clientY, t: nowMs }],
      isDragging: false,
      blockedMixed: false
    };
    renderDice();
  }, { capture: true });

  window.addEventListener('pointermove', (e) => {
    if (!dragState) {
      if (activeDice.length === 0) {
        if (tabletop.style.cursor === 'grab' || tabletop.style.cursor === 'grabbing') tabletop.style.cursor = '';
        return;
      }
      if (!window._isDraggingSheet && tabletop.contains(e.target) && !e.target.closest('#die-action-popup, #entity-action-popup, #icon-chooser-backdrop, #dice-popover, .folder-tabs-bar, .folder-drawer, .tabletop-ctrl-bar, #minimap-container, #tabletop-context-menu')) {
        const hovered = hitTestDieAtClientPoint(e.clientX, e.clientY);
        if (hovered) {
          tabletop.style.cursor = 'grab';
        } else if (tabletop.style.cursor === 'grab' || tabletop.style.cursor === 'grabbing') {
          tabletop.style.cursor = '';
        }
      } else if (tabletop.style.cursor === 'grab' || tabletop.style.cursor === 'grabbing') {
        tabletop.style.cursor = '';
      }
      return;
    }

    if (e.pointerId !== dragState.pointerId) return;
    if (e.pointerType === 'mouse' && e.buttons === 0) {
      finishDieDrag(null, true);
      return;
    }

    const nowMs = performance.now();
    dragState.curClientX = e.clientX;
    dragState.curClientY = e.clientY;
    dragState.samples.push({ x: e.clientX, y: e.clientY, t: nowMs });
    while (dragState.samples.length > 2 && (nowMs - dragState.samples[0].t) > 140) {
      dragState.samples.shift();
    }

    const moveDist = Math.hypot(e.clientX - dragState.startClientX, e.clientY - dragState.startClientY);
    if (!dragState.isDragging && moveDist >= DIE_DRAG_DEADZONE_PX) {
      if (dragState.kind === 'mixed') {
        if (!dragState.blockedMixed) {
          dragState.blockedMixed = true;
          showDiceDragStatus('Mixed selection: drag disabled');
          openOrUpdateDieActionPopup();
        }
        return;
      }
      dragState.isDragging = true;
      tabletop.style.cursor = 'grabbing';
    }

    if (!dragState.isDragging) return;

    // Manual die number dial when dragging inside the die selection circle
    if (dragState.dialInfo && !dragState.exitedDialZone) {
      const di = dragState.dialInfo;
      const rect = tabletop.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const distFromCenter = Math.hypot(sx - di.centerX, sy - di.centerY);
      if (distFromCenter <= di.dialRadius) {
        dragState.mode = 'dial';
        const ang = Math.atan2(sy - di.centerY, sx - di.centerX);
        if (di.lastAngle == null) {
          di.lastAngle = ang;
        } else {
          let da = ang - di.lastAngle;
          while (da > Math.PI) da -= Math.PI * 2;
          while (da < -Math.PI) da += Math.PI * 2;
          di.accumAngle += da;
          di.lastAngle = ang;
        }
        const faceCount = di.orderedFaces.length;
        const stepRad = (Math.PI * 2) / Math.min(12, Math.max(4, faceCount));
        const steps = Math.round(di.accumAngle / stepRad);
        const nextOrderIdx = ((di.origOrderIdx + steps) % faceCount + faceCount) % faceCount;
        const nextEntry = di.orderedFaces[nextOrderIdx];
        if (nextEntry && (di.die.targetFaceIdx !== nextEntry.idx || !di.modified)) {
          di.die.targetFaceIdx = nextEntry.idx;
          di.die.result = String(nextEntry.face.label);
          const tq = computeTargetQuatForFace(di.die.mesh, nextEntry.idx, di.die.dieType);
          di.die.q = tq;
          di.die.targetQ = tq;
          di.modified = true;
        }
        openOrUpdateDieActionPopup();
        showDiceDragStatus(`Set ${di.die.dieType.toUpperCase()} = ${di.die.result} (Rotate clockwise to adjust, pull past ring to reroll)`);
        renderDice();
        return;
      } else {
        // Exited selection circle -> switch seamlessly to drag-to-reroll
        dragState.exitedDialZone = true;
        dragState.mode = 'reroll';
        if (di.modified) {
          di.die.result = di.origResult;
          di.die.targetFaceIdx = di.origTargetFaceIdx;
          di.die.q = di.origQ.slice(0, 4);
          di.die.targetQ = di.origTargetQ.slice(0, 4);
          di.die.manualSet = di.origManualSet;
          di.modified = false;
        }
        if (dieActionPopup) dieActionPopup.hidden = true;
      }
    } else if (dieActionPopup && !dieActionPopup.hidden) {
      dieActionPopup.hidden = true;
    }

    const curWorld = screenToWorldOnTable(e.clientX, e.clientY);
    let dx = curWorld.x - dragState.startWorld.x;
    let dy = curWorld.y - dragState.startWorld.y;

    const draggedDice = activeDice.filter(d => dragState.dieIds.has(d.id));
    if (draggedDice.length === 0) return;

    // Group-clamp delta so linked dice & pairs preserve exact relative offsets
    let minDx = -Infinity, maxDx = Infinity, minDy = -Infinity, maxDy = Infinity;
    draggedDice.forEach(d => {
      const orig = dragState.origPositions.get(d.id);
      if (!orig) return;
      const margin = d.radius + 36;
      minDx = Math.max(minDx, margin - orig.x);
      maxDx = Math.min(maxDx, (WORLD_SIZE - margin) - orig.x);
      minDy = Math.max(minDy, margin - orig.y);
      maxDy = Math.min(maxDy, (WORLD_SIZE - margin) - orig.y);
    });
    if (minDx <= maxDx) dx = Math.max(minDx, Math.min(maxDx, dx));
    if (minDy <= maxDy) dy = Math.max(minDy, Math.min(maxDy, dy));

    const liftExtra = dragState.kind === 'locked' ? 22 : 28;
    draggedDice.forEach(d => {
      const orig = dragState.origPositions.get(d.id);
      if (!orig) return;
      d.x = orig.x + dx;
      d.y = orig.y + dy;
      d.z = d.radius * 0.72 + liftExtra;
    });

    const logicalCount = countLogicalDice(draggedDice);
    if (dragState.kind === 'locked') {
      showDiceDragStatus(logicalCount > 1 ? `Moving ${logicalCount} locked dice (Esc to cancel)` : 'Moving locked die (Esc to cancel)');
    } else {
      showDiceDragStatus(logicalCount > 1 ? `Release to reroll ${logicalCount} dice (Esc to cancel)` : 'Release to reroll (Esc to cancel)');
    }
    renderDice();
  });

  function finishDieDrag(e, cancelled = false) {
    if (!dragState || (e && e.pointerId !== dragState.pointerId)) return;
    const st = dragState;
    dragState = null;
    showDiceDragStatus('');
    if (tabletop.style.cursor === 'grabbing') tabletop.style.cursor = '';

    const groupDice = activeDice.filter(d => st.dieIds.has(d.id));

    if (cancelled) {
      if (st.dialInfo && st.dialInfo.modified) {
        const di = st.dialInfo;
        di.die.result = di.origResult;
        di.die.targetFaceIdx = di.origTargetFaceIdx;
        di.die.q = di.origQ.slice(0, 4);
        di.die.targetQ = di.origTargetQ.slice(0, 4);
        di.die.manualSet = di.origManualSet;
      }
      groupDice.forEach(d => {
        const orig = st.origPositions.get(d.id);
        if (orig) {
          d.x = orig.x;
          d.y = orig.y;
          d.z = orig.z;
        }
      });
      syncAllFadePauses(performance.now());
      if (selectedDieIds.size > 0) openOrUpdateDieActionPopup();
      renderDice();
      scheduleFadeWakeup();
      return;
    }

    if (st.blockedMixed) {
      openOrUpdateDieActionPopup();
      renderDice();
      return;
    }

    if (!st.isDragging) {
      // Standard click -> open action popup
      openOrUpdateDieActionPopup();
      renderDice();
      return;
    }

    if (st.mode === 'dial' && st.dialInfo) {
      const die = st.dialInfo.die;
      die.manualSet = true;
      die.locked = false;
      die.settled = true;
      die.fadeMode = 'normal';
      die.fadeAccumMs = 0;
      die.fadeResumedAt = null;
      openOrUpdateDieActionPopup();
      renderDice();
      scheduleAutoSave();
      if (window.broadcastP2PDiceUpdate) {
        window.broadcastP2PDiceUpdate({
          action: 'set',
          dice: [serializeSingleDie(die)]
        });
      }
      return;
    }

    if (st.kind === 'locked') {
      const stillLocked = groupDice.filter(d => d.locked && d.fadeMode !== 'removing');
      stillLocked.forEach(d => {
        d.z = d.radius * 0.72;
      });
      closeDieActionPopup(true);
      if (stillLocked.length > 0) {
        scheduleAutoSave();
        if (window.broadcastP2PDiceUpdate) {
          window.broadcastP2PDiceUpdate({
            action: 'move',
            dice: stillLocked.map(serializeSingleDie)
          });
        }
      }
      renderDice();
      return;
    }

    if (st.kind === 'unlocked') {
      const oldest = st.samples[0] || { x: st.startClientX, y: st.startClientY, t: performance.now() - 80 };
      const newest = st.samples[st.samples.length - 1] || { x: st.curClientX, y: st.curClientY, t: performance.now() };
      const w0 = screenToWorldOnTable(oldest.x, oldest.y);
      const w1 = screenToWorldOnTable(newest.x, newest.y);
      const dtSec = Math.max(0.03, (newest.t - oldest.t) / 1000);
      let vx = (w1.x - w0.x) / dtSec;
      let vy = (w1.y - w0.y) / dtSec;
      let speed = Math.hypot(vx, vy);

      if (speed < 280) {
        const curW = screenToWorldOnTable(st.curClientX, st.curClientY);
        const totalDx = curW.x - st.startWorld.x;
        const totalDy = curW.y - st.startWorld.y;
        const totalDist = Math.hypot(totalDx, totalDy);
        if (totalDist > 1) {
          vx = (totalDx / totalDist) * 400;
          vy = (totalDy / totalDist) * 400;
        } else {
          const a = Math.random() * Math.PI * 2;
          vx = Math.cos(a) * 400;
          vy = Math.sin(a) * 400;
        }
      } else if (speed > 560) {
        const s = 560 / speed;
        vx *= s;
        vy *= s;
      }

      closeDieActionPopup(true);
      rerollSelectedDice(groupDice, { vx, vy, fromCurrentPositions: true });
    }
  }

  window.addEventListener('pointerup', (e) => {
    if (dragState && e.pointerId === dragState.pointerId) armDieClickSuppression();
    finishDieDrag(e, false);
  });
  window.addEventListener('pointercancel', (e) => finishDieDrag(e, true));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Shift' && dieActionPopup) {
      dieActionPopup.classList.add('is-shift-passthrough');
    }
    if (e.key === 'Escape') {
      if (activeDieDrag) return;
      if (dragState) {
        e.preventDefault();
        finishDieDrag(null, true);
      } else if (popupOpen || selectedDieIds.size > 0) {
        e.preventDefault();
        closeDieActionPopup(true);
        renderDice();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift' && dieActionPopup) {
      dieActionPopup.classList.remove('is-shift-passthrough');
    }
  });

  window.addEventListener('blur', () => {
    if (dieActionPopup) dieActionPopup.classList.remove('is-shift-passthrough');
    if (dragState) finishDieDrag(null, true);
  });

  window.tryParseAndRollDice = rollDiceExpression;
  window.receiveRemoteDiceRoll = function(rollData) {
    launchRollOnTable(rollData, false);
  };
  window.receiveRemoteDiceUpdate = function(update) {
    if (!update || !update.action || !Array.isArray(update.dice)) return;
    const nowMs = performance.now();
    let lockedChanged = false;
    let selectedAffected = false;

    if (update.action === 'set') {
      update.dice.forEach(sd => {
        if (!sd || !sd.id) return;
        const existing = activeDice.find(d => d.id === sd.id);
        if (existing) {
          if (dragState && dragState.dieIds.has(existing.id)) return;
          existing.result = String(sd.result != null ? sd.result : existing.result);
          if (typeof sd.targetFaceIdx === 'number' && existing.mesh && existing.mesh.faces[sd.targetFaceIdx]) {
            existing.targetFaceIdx = sd.targetFaceIdx;
          }
          if (Array.isArray(sd.q) && sd.q.length === 4 && sd.q.every(Number.isFinite) && Math.hypot(sd.q[0], sd.q[1], sd.q[2], sd.q[3]) > 1e-6) {
            existing.q = qNorm(sd.q);
            existing.targetQ = existing.q;
          }
          existing.manualSet = true;
          existing.locked = !!sd.locked;
          existing.settled = true;
          existing.fadeMode = 'normal';
          existing.fadeAccumMs = 0;
          existing.fadeResumedAt = null;
          if (selectedDieIds.has(existing.id)) selectedAffected = true;
          lockedChanged = true;
        } else if (!isDieRecentlyRemoved(sd.id, nowMs)) {
          const revived = deserializeLockedDie({ ...sd, manualSet: true, locked: !!sd.locked });
          if (revived) {
            activeDice.push(revived);
            lockedChanged = true;
          }
        }
      });
      if (popupOpen && selectedAffected) openOrUpdateDieActionPopup();
      renderDice();
    } else if (update.action === 'lock' || update.action === 'move') {
      update.dice.forEach(sd => {
        if (!sd || !sd.id) return;
        if (update.action === 'move' && isDieRecentlyRemoved(sd.id, nowMs)) return;
        const existing = activeDice.find(d => d.id === sd.id);
        if (existing) {
          if (dragState && dragState.dieIds.has(existing.id)) return;
          if (update.action === 'lock') recentlyRemovedDieIds.delete(sd.id);
          existing.locked = true;
          existing.settled = true;
          existing.fadeMode = 'normal';
          existing.removeStartedAt = null;
          existing.fadeAccumMs = 0;
          existing.fadeResumedAt = null;
          if (Number.isFinite(sd.x)) existing.x = sd.x;
          if (Number.isFinite(sd.y)) existing.y = sd.y;
          existing.z = existing.radius * 0.72;
          if (Array.isArray(sd.q) && sd.q.length === 4 && sd.q.every(Number.isFinite) && Math.hypot(sd.q[0], sd.q[1], sd.q[2], sd.q[3]) > 1e-6) {
            existing.q = qNorm(sd.q);
            existing.targetQ = existing.q;
          }
          if (selectedDieIds.has(existing.id)) selectedAffected = true;
          lockedChanged = true;
        } else {
          if (isDieRecentlyRemoved(sd.id, nowMs)) return;
          const revived = deserializeLockedDie(sd);
          if (revived) {
            activeDice.push(revived);
            lockedChanged = true;
          }
        }
      });
      if (popupOpen && selectedAffected) openOrUpdateDieActionPopup();
      renderDice();
    } else if (update.action === 'unlock') {
      const affectedDrag = dragState && update.dice.some(sd => sd && sd.id && dragState.dieIds.has(sd.id));
      if (affectedDrag) finishDieDrag(null, true);
      update.dice.forEach(sd => {
        if (!sd || !sd.id) return;
        const existing = activeDice.find(d => d.id === sd.id);
        if (existing) {
          existing.locked = false;
          existing.fadeMode = 'normal';
          existing.fadeAccumMs = 0;
          existing.fadeResumedAt = isDieFadePaused(existing) ? null : nowMs;
          if (selectedDieIds.has(existing.id)) selectedAffected = true;
          lockedChanged = true;
        }
      });
      if (popupOpen && selectedAffected) openOrUpdateDieActionPopup();
      renderDice();
      scheduleFadeWakeup();
    } else if (update.action === 'remove') {
      const affectedDrag = dragState && update.dice.some(sd => sd && sd.id && dragState.dieIds.has(sd.id));
      if (affectedDrag) finishDieDrag(null, true);
      update.dice.forEach(sd => {
        if (!sd || !sd.id) return;
        markDieRemoved(sd.id, nowMs);
        const existing = activeDice.find(d => d.id === sd.id);
        if (existing) {
          if (existing.locked) lockedChanged = true;
          existing.locked = false;
          existing.fadeMode = 'removing';
          existing.removeStartedAt = nowMs;
          if (selectedDieIds.delete(existing.id)) selectedAffected = true;
        }
      });
      if (popupOpen) {
        if (pruneAndExpandSelection().length === 0) closeDieActionPopup(false);
        else if (selectedAffected) openOrUpdateDieActionPopup();
      }
      startDiceLoop();
    }

    if (lockedChanged && host.getCurrentUserRole() === 'gm') {
      scheduleAutoSave();
    }
  };

  window.getSerializedLockedDice = function() {
    return activeDice
      .filter(d => (d.locked || d.manualSet) && d.fadeMode !== 'removing')
      .map(serializeSingleDie);
  };

  window.getMinimapDice = function() {
    const half = WORLD_SIZE / 2;
    const out = [];
    activeDice.forEach(d => {
      if (!d || d.fadeMode === 'removing') return;
      const vp = rotatePointCW(d.x, d.y, half, half, host.getCurrentViewRotation());
      out.push({ vx: vp.x, vy: vp.y, color: d.color || USER_COLOR });
    });
    return out;
  };

  window.restoreLockedDice = function(lockedList, replaceLockedOnly = true) {
    const incoming = Array.isArray(lockedList) ? lockedList : [];
    if (!replaceLockedOnly) {
      clearPendingSpawnTimers();
      if (dragState) finishDieDrag(null, true);
      closeDieActionPopup(true);
      hideDiceTotalHud();
    }
    const draggedIds = dragState ? dragState.dieIds : new Set();
    const preservedDragged = replaceLockedOnly ? activeDice.filter(d => d.locked && draggedIds.has(d.id)) : [];
    const incomingIds = new Set(incoming.map(sd => sd && sd.id).filter(Boolean));
    const unlockedKeep = replaceLockedOnly ? activeDice.filter(d => !d.locked && !incomingIds.has(d.id)) : [];

    const restored = [];
    const seenIds = new Set(preservedDragged.map(d => d.id));
    incoming.forEach(sd => {
      if (!sd || !sd.dieType) return;
      if (sd.id && seenIds.has(sd.id)) return;
      const die = deserializeLockedDie(sd);
      if (die) {
        restored.push(die);
        seenIds.add(die.id);
      }
    });

    activeDice = [...unlockedKeep, ...preservedDragged, ...restored];
    if (popupOpen) {
      if (pruneAndExpandSelection().length === 0) closeDieActionPopup(false);
      else openOrUpdateDieActionPopup();
    }
    renderDice();
    scheduleFadeWakeup();
  };

  window.clearTableDice = function(broadcast = true) {
    clearPendingSpawnTimers();
    const nowMs = performance.now();
    if (dragState && dragState.kind !== 'locked') {
      finishDieDrag(null, true);
    }
    // Preserve locked dice when clearing the table
    activeDice = activeDice.filter(d => d.locked && d.fadeMode !== 'removing');
    selectedDieIds.forEach(id => {
      if (!activeDice.some(d => d.id === id)) selectedDieIds.delete(id);
    });
    if (popupOpen) {
      if (pruneAndExpandSelection().length === 0) closeDieActionPopup(false);
      else openOrUpdateDieActionPopup();
    }
    hideDiceTotalHud();
    if (fadeWakeTimer) {
      clearTimeout(fadeWakeTimer);
      fadeWakeTimer = null;
    }
    if (animFrameId) {
      cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
    renderDice();
    if (activeDice.some(d => d.settledAt && (nowMs - d.settledAt) < 3100)) {
      startDiceLoop();
    }
    if (broadcast && window.broadcastP2PDiceClear) {
      window.broadcastP2PDiceClear();
    }
  };

  window.getTableDiceState = function() {
    const ctx = getTabletopProjectionContext();
    const rect = tabletop.getBoundingClientRect();
    return activeDice.map(d => {
      const p = projectWorldPoint(d.x, d.y, d.radius, ctx);
      return {
        id: d.id,
        pairId: d.pairId || null,
        dieType: d.dieType,
        result: d.result,
        locked: !!d.locked,
        selected: selectedDieIds.has(d.id),
        settled: !!d.settled,
        fadeMode: d.fadeMode,
        opacity: d.opacity != null ? d.opacity : 1,
        x: d.x,
        y: d.y,
        clientX: rect.left + p.sx,
        clientY: rect.top + p.sy,
        screenRadius: p.screenRadius
      };
    });
  };

  // Hydrate any locked dice loaded from storage before init3DDiceEngine() initialized
  const _pending = host.getPendingLockedDice();
          if (Array.isArray(_pending)) {
            window.restoreLockedDice(_pending, true);
            host.setPendingLockedDice(null);
  }

  // Wire Floating Dice Roller (draggable header + click/drag-right to scale count 1..12)
  const diceDragHandle = document.getElementById('dice-popover-drag-handle');
  const btnCloseDice = document.getElementById('btn-close-dice');
  const diceDragHud = document.getElementById('dice-drag-hud');
  const diceDragExpr = document.getElementById('dice-drag-expr');
  const diceDragPips = diceDragHud ? Array.from(diceDragHud.querySelectorAll('.dice-drag-pip')) : [];
  const DICE_POS_KEY = 'dankelf_dice_roller_pos_v1';

  function applyDiceRollerPos(left, top) {
    if (!dicePopover) return;
    const rect = dicePopover.getBoundingClientRect();
    const w = rect.width || 238;
    const h = rect.height || 180;
    const clampedLeft = Math.max(8, Math.min(window.innerWidth - w - 8, left));
    const clampedTop = Math.max(8, Math.min(window.innerHeight - h - 8, top));
    dicePopover.style.left = `${Math.round(clampedLeft)}px`;
    dicePopover.style.top = `${Math.round(clampedTop)}px`;
  }

  function restoreDiceRollerPos() {
    if (!dicePopover) return;
    try {
      const saved = JSON.parse(localStorage.getItem(DICE_POS_KEY) || 'null');
      if (saved && Number.isFinite(saved.left) && Number.isFinite(saved.top)) {
        applyDiceRollerPos(saved.left, saved.top);
        return;
      }
    } catch (_) {}
    applyDiceRollerPos(336, 16);
  }

  if (dicePopover) {
    dicePopover.addEventListener('toggle', (e) => {
      if (e.newState === 'open') restoreDiceRollerPos();
    });
    window.addEventListener('resize', () => {
      if (dicePopover.matches(':popover-open')) {
        const r = dicePopover.getBoundingClientRect();
        applyDiceRollerPos(r.left, r.top);
      }
    });
  }

  if (btnCloseDice && dicePopover) {
    btnCloseDice.addEventListener('click', (e) => {
      e.stopPropagation();
      try { dicePopover.hidePopover(); } catch (_) {}
    });
  }

  if (diceDragHandle && dicePopover) {
    let panelDrag = null;
    diceDragHandle.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target.closest('#btn-close-dice')) return;
      e.stopPropagation();
      e.preventDefault();
      const r = dicePopover.getBoundingClientRect();
      panelDrag = {
        pointerId: e.pointerId,
        offsetX: e.clientX - r.left,
        offsetY: e.clientY - r.top
      };
      dicePopover.classList.add('is-dragging');
      diceDragHandle.setPointerCapture(e.pointerId);
    });
    diceDragHandle.addEventListener('pointermove', (e) => {
      if (!panelDrag || e.pointerId !== panelDrag.pointerId) return;
      applyDiceRollerPos(e.clientX - panelDrag.offsetX, e.clientY - panelDrag.offsetY);
    });
    const endPanelDrag = (e) => {
      if (!panelDrag || e.pointerId !== panelDrag.pointerId) return;
      panelDrag = null;
      dicePopover.classList.remove('is-dragging');
      try { diceDragHandle.releasePointerCapture(e.pointerId); } catch (_) {}
      const r = dicePopover.getBoundingClientRect();
      try {
        localStorage.setItem(DICE_POS_KEY, JSON.stringify({ left: Math.round(r.left), top: Math.round(r.top) }));
      } catch (_) {}
    };
    diceDragHandle.addEventListener('pointerup', endPanelDrag);
    diceDragHandle.addEventListener('pointercancel', endPanelDrag);
  }

  let activeDieDrag = null;
  function updateDieDragHud(die, count) {
    if (!diceDragHud || !diceDragExpr) return;
    diceDragExpr.textContent = `${count}${die}`;
    diceDragPips.forEach((pip, idx) => {
      pip.classList.toggle('is-active', idx < count);
    });
    diceDragHud.classList.add('is-visible');
  }

  function clearDieDragState() {
    if (!activeDieDrag) return;
    const { btn, pointerId } = activeDieDrag;
    activeDieDrag = null;
    btn.classList.remove('is-scaling');
    try { btn.releasePointerCapture(pointerId); } catch (_) {}
    if (diceDragHud) diceDragHud.classList.remove('is-visible');
    document.body.style.cursor = '';
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeDieDrag) {
      e.preventDefault();
      clearDieDragState();
    }
  });

  document.querySelectorAll('.dice-tray-btn[data-die]').forEach(btn => {
    btn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.stopPropagation();
      e.preventDefault();
      const die = btn.dataset.die;
      activeDieDrag = {
        btn,
        die,
        pointerId: e.pointerId,
        startX: e.clientX,
        count: 1
      };
      btn.classList.add('is-scaling');
      btn.setPointerCapture(e.pointerId);
      updateDieDragHud(die, 1);
    });

    btn.addEventListener('pointermove', (e) => {
      if (!activeDieDrag || activeDieDrag.btn !== btn || e.pointerId !== activeDieDrag.pointerId) return;
      const dx = e.clientX - activeDieDrag.startX;
      const count = dx < 12 ? 1 : Math.min(12, Math.max(1, 1 + Math.floor(dx / 22)));
      if (dx >= 12) document.body.style.cursor = 'ew-resize';
      if (count !== activeDieDrag.count) {
        activeDieDrag.count = count;
        updateDieDragHud(activeDieDrag.die, count);
      }
    });

    btn.addEventListener('pointerup', (e) => {
      if (!activeDieDrag || activeDieDrag.btn !== btn || e.pointerId !== activeDieDrag.pointerId) return;
      e.stopPropagation();
      const { die, count } = activeDieDrag;
      clearDieDragState();
      rollDiceExpression(`${count}${die}`);
    });

    btn.addEventListener('pointercancel', (e) => {
      if (!activeDieDrag || activeDieDrag.btn !== btn || e.pointerId !== activeDieDrag.pointerId) return;
      clearDieDragState();
    });

    // Keyboard accessibility (Enter / Space)
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        rollDiceExpression(`1${btn.dataset.die}`);
      }
    });
  });

  if (btnClearDice) {
    btnClearDice.addEventListener('click', (e) => {
      e.stopPropagation();
      window.clearTableDice(true);
    });
  }
};
