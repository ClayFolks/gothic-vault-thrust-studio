// Made by Farbod Yekta.
// Gothic Vault & Masonry Thrust-Line Studio - equilibrium engine.
// Voussoir self-weight, funicular (thrust) line construction from the crown,
// admissible-thrust search, geometric factor of safety (Heyman) and hinge detection.

export type ArchType = 'gothic' | 'roman' | 'catenary';

export interface ArchParams {
  type: ArchType;
  span: number;        // clear span between springings (intrados), m
  riseRatio: number;   // rise / span of the centre-line (gothic & catenary)
  thickness: number;   // radial thickness, m
  voussoirs: number;   // count over the full arch (odd preferred)
  depth: number;       // out-of-plane depth, m
  density: number;     // kg/m^3
  buttress: number;    // flying-buttress horizontal reaction as a fraction of crown thrust demand (0..1.5)
  buttressLevel: number; // height of buttress application as fraction of rise (0.3..0.9)
  surcharge: number;   // fill / surcharge load factor on extrados (0 = none)
}

export const DEFAULT_ARCH: ArchParams = {
  type: 'gothic', span: 8, riseRatio: 0.87, thickness: 0.55, voussoirs: 21, depth: 1, density: 2400,
  buttress: 0, buttressLevel: 0.55, surcharge: 0,
};

export interface Pt { x: number; y: number; }

export interface Joint {
  s: number;          // arc-length parameter from left springing
  c: Pt;              // centre-line point
  inner: Pt;          // intrados
  outer: Pt;          // extrados
  normal: Pt;         // unit normal pointing outward
  angle: number;      // tangent angle
}

export interface Block { weight: number; centroid: Pt; joints: [number, number]; }

export interface ThrustResult {
  joints: Joint[];
  blocks: Block[];
  centreline: Pt[];
  intrados: Pt[];
  extrados: Pt[];
  thrustLine: Pt[];
  crownThrust: number;       // N, horizontal thrust at crown
  minThrust: number | null;  // admissible range
  maxThrust: number | null;
  springingThrust: number;   // horizontal reaction at springing (after buttress)
  buttressForce: number;
  eccentricity: number[];    // signed eccentricity / (t/2) at each joint, NaN if no line
  maxEccentricityRatio: number; // |e| / (t/2)
  withinMiddleThird: boolean;
  stable: boolean;
  hinges: { joint: number; side: 'intrados' | 'extrados' }[];
  geometricFS: number;
  totalWeight: number;
  crownY: number;
}

const G = 9.80665;

/** Centre-line point at parameter u in [0,1] from left springing to right springing, plus tangent. */
function centreAt(p: ArchParams, u: number): { p: Pt; t: Pt } {
  const L = p.span + p.thickness; // centre-line span
  const x0 = -L / 2;
  if (p.type === 'roman') {
    const R = L / 2;
    const a = Math.PI * (1 - u);
    return { p: { x: R * Math.cos(a), y: R * Math.sin(a) }, t: { x: Math.sin(a), y: -Math.cos(a) } };
  }
  if (p.type === 'catenary') {
    // y = a (cosh(L/2a) - cosh(x/a)), choose a so rise = riseRatio * span
    const rise = p.riseRatio * p.span;
    let lo = 0.01, hi = 1e4;
    const f = (a: number) => a * (Math.cosh(L / (2 * a)) - 1) - rise;
    for (let i = 0; i < 200; i++) { const mid = Math.sqrt(lo * hi); if (f(mid) > 0) lo = mid; else hi = mid; }
    const a = Math.sqrt(lo * hi);
    const x = x0 + u * L;
    return { p: { x, y: a * (Math.cosh(L / (2 * a)) - Math.cosh(x / a)) }, t: { x: 1, y: -Math.sinh(x / a) } };
  }
  // pointed Gothic: two circular arcs. Left arc centred at (d, 0) on the springing line, right arc centred at (-d, 0).
  // Choose d and radius so the arcs meet at the crown at height = riseRatio * span and start at x = -L/2.
  const rise = p.riseRatio * p.span;
  // left springing (-L/2, 0). Centre at (c, 0) with c > -L/2. Radius R = c + L/2. Crown at x=0: (0 - c)^2 + rise^2 = R^2.
  // c^2 + rise^2 = c^2 + c L + L^2/4 => c = (rise^2 - L^2/4) / L
  const c = (rise * rise - (L * L) / 4) / L;
  const R = c + L / 2;
  const aStart = Math.PI; // at springing relative to centre (c, 0): angle pi
  const aEnd = Math.atan2(rise, -c); // crown relative to centre
  if (u <= 0.5) {
    const a = aStart + (aEnd - aStart) * (u / 0.5);
    return { p: { x: c + R * Math.cos(a), y: R * Math.sin(a) }, t: { x: -Math.sin(a), y: Math.cos(a) } };
  }
  const m = centreAt(p, 1 - u);
  return { p: { x: -m.p.x, y: m.p.y }, t: { x: m.t.x, y: -m.t.y } };
}

export function geometry(p: ArchParams) {
  const N = 240;
  const pts: { p: Pt; t: Pt; s: number }[] = [];
  let s = 0;
  for (let i = 0; i <= N; i++) {
    const c = centreAt(p, i / N);
    const tl = Math.hypot(c.t.x, c.t.y) || 1;
    const t = { x: c.t.x / tl, y: c.t.y / tl };
    if (i > 0) s += Math.hypot(c.p.x - pts[i - 1].p.x, c.p.y - pts[i - 1].p.y);
    pts.push({ p: c.p, t, s });
  }
  const total = s;
  const at = (sf: number) => {
    const target = sf * total;
    let i = 1;
    while (i < pts.length - 1 && pts[i].s < target) i++;
    const a = pts[i - 1], b = pts[i];
    const f = (target - a.s) / Math.max(b.s - a.s, 1e-12);
    return { p: { x: a.p.x + (b.p.x - a.p.x) * f, y: a.p.y + (b.p.y - a.p.y) * f }, t: b.t };
  };
  const half = p.thickness / 2;
  const jointAt = (sf: number): Joint => {
    const q = at(sf);
    // outward normal: rotate tangent; choose the normal pointing away from the arch interior (upward-ish / outward)
    let n = { x: -q.t.y, y: q.t.x };
    const radial = { x: q.p.x, y: q.p.y };
    if (n.x * radial.x + n.y * radial.y < 0) n = { x: -n.x, y: -n.y };
    return {
      s: sf, c: q.p, angle: Math.atan2(q.t.y, q.t.x), normal: n,
      outer: { x: q.p.x + n.x * half, y: q.p.y + n.y * half },
      inner: { x: q.p.x - n.x * half, y: q.p.y - n.y * half },
    };
  };
  const nv = Math.max(3, Math.round(p.voussoirs));
  const joints: Joint[] = [];
  for (let i = 0; i <= nv; i++) joints.push(jointAt(i / nv));
  const centreline: Pt[] = [], intrados: Pt[] = [], extrados: Pt[] = [];
  for (let i = 0; i <= N; i++) { const j = jointAt(i / N); centreline.push(j.c); intrados.push(j.inner); extrados.push(j.outer); }
  // blocks between joints
  const blocks: Block[] = [];
  for (let i = 0; i < nv; i++) {
    const M = 12;
    let area = 0, cx = 0, cy = 0;
    const poly: Pt[] = [];
    for (let k = 0; k <= M; k++) poly.push(jointAt((i + k / M) / nv).outer);
    for (let k = M; k >= 0; k--) poly.push(jointAt((i + k / M) / nv).inner);
    for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length];
      const cross = a.x * b.y - b.x * a.y;
      area += cross; cx += (a.x + b.x) * cross; cy += (a.y + b.y) * cross;
    }
    area /= 2;
    cx /= 6 * area; cy /= 6 * area;
    let w = Math.abs(area) * p.depth * p.density * G;
    if (p.surcharge > 0) {
      const top = jointAt((i + 0.5) / nv);
      const fillHeight = Math.max(0, joints[Math.floor(nv / 2)].outer.y + p.thickness * 0.5 - top.outer.y);
      const segLen = total / nv;
      w += p.surcharge * fillHeight * segLen * p.depth * 1800 * G;
    }
    blocks.push({ weight: w, centroid: { x: cx, y: cy }, joints: [i, i + 1] });
  }
  return { joints, blocks, centreline, intrados, extrados, crownY: joints[Math.floor(nv / 2)].c.y };
}

interface LinePoint { pt: Pt; H: number; V: number; }

interface Station { x: number; joint: Joint | null; blockBefore: Block | null; }

/**
 * Funicular construction from the crown toward one springing.
 * Stations are ordered from the crown outward: the crown point, then each joint, with the
 * voussoir lying between consecutive stations. Between loads the thrust line is straight with
 * slope dy/dx = -V/H, where V is the accumulated downward load (measured positive).
 */
function march(stations: Station[], H0: number, y0: number, p: ArchParams, crownY: number, buttressRef: number): LinePoint[] {
  const out: LinePoint[] = [];
  let H = H0, V = 0;
  let cur: Pt = { x: 0, y: y0 };
  let applied = false;
  out.push({ pt: { ...cur }, H, V });
  for (let i = 1; i < stations.length; i++) {
    const st = stations[i];
    const b = st.blockBefore!;
    const xc = b.centroid.x;
    const dir = Math.sign(st.x - cur.x) || 1;
    const cBetween = (xc - cur.x) * dir >= -1e-9 && (st.x - xc) * dir >= -1e-9;
    let y: number;
    if (cBetween) {
      const yc = cur.y - (V / H) * Math.abs(xc - cur.x);
      V += b.weight;
      y = yc - (V / H) * Math.abs(st.x - xc);
    } else {
      y = cur.y - (V / H) * Math.abs(st.x - cur.x);
      V += b.weight;
    }
    cur = { x: st.x, y };
    if (!applied && p.buttress > 0 && st.joint && st.joint.c.y / Math.max(crownY, 1e-9) <= p.buttressLevel) {
      // flying buttress delivers an inward horizontal reaction, reducing the thrust carried below it
      H = H0 * (1 - p.buttress);
      applied = true;
      if (Math.abs(H) < 1e-6 * Math.abs(H0)) H = 1e-6 * H0;
    }
    out.push({ pt: { ...cur }, H, V });
  }
  void buttressRef;
  return out;
}

function stationsFor(geo: ReturnType<typeof geometry>, dir: -1 | 1): Station[] {
  const joints = geo.joints, nv = joints.length - 1;
  const sts: Station[] = [{ x: 0, joint: null, blockBefore: null }];
  // blocks: block i lies between joint i and joint i+1. Crown is at arc fraction 0.5.
  if (nv % 2 === 1) {
    const cb = (nv - 1) / 2; // crown block
    const half: Block = { ...geo.blocks[cb], weight: geo.blocks[cb].weight / 2 };
    let prevBlock: Block = half;
    for (let j = cb + (dir < 0 ? 0 : 1); dir < 0 ? j >= 0 : j <= nv; j += dir) {
      sts.push({ x: joints[j].c.x, joint: joints[j], blockBefore: prevBlock });
      const nb = dir < 0 ? j - 1 : j;
      prevBlock = geo.blocks[nb];
    }
  } else {
    const cj = nv / 2;
    let prevBlock: Block | null = null;
    for (let j = cj + dir; dir < 0 ? j >= 0 : j <= nv; j += dir) {
      const nb = dir < 0 ? j : j - 1;
      sts.push({ x: joints[j].c.x, joint: joints[j], blockBefore: prevBlock ?? geo.blocks[nb] });
      prevBlock = geo.blocks[dir < 0 ? j - 1 : j];
    }
  }
  return sts;
}

function trace(geo: ReturnType<typeof geometry>, p: ArchParams, H: number, y0: number) {
  const joints = geo.joints, nv = joints.length - 1;
  const ecc: number[] = new Array(joints.length).fill(NaN);
  const line: Pt[] = [];
  const left = march(stationsFor(geo, -1), H, y0, p, geo.crownY, 0);
  const right = march(stationsFor(geo, 1), H, y0, p, geo.crownY, 0);
  const record = (sts: Station[], res: LinePoint[]) => {
    sts.forEach((st, i) => {
      if (!st.joint) return;
      const idx = joints.indexOf(st.joint);
      ecc[idx] = jointCoord(st.joint, res[i].pt);
    });
  };
  record(stationsFor(geo, -1), left);
  record(stationsFor(geo, 1), right);
  if (nv % 2 === 0) {
    const cj = joints[nv / 2];
    ecc[nv / 2] = jointCoord(cj, { x: cj.c.x, y: y0 });
  }
  for (let i = left.length - 1; i >= 0; i--) line.push(left[i].pt);
  for (let i = 1; i < right.length; i++) line.push(right[i].pt);
  return { line, ecc, left, right };
}

function evaluate(geo: ReturnType<typeof geometry>, p: ArchParams, H: number, y0: number) {
  const tr = trace(geo, p, H, y0);
  const ecc = tr.ecc;
  let maxMid = 0;
  for (const e of ecc) { if (!isFinite(e)) { maxMid = Infinity; break; } maxMid = Math.max(maxMid, Math.abs(e)); }
  return { line: tr.line, ecc, left: tr.left, maxOut: maxMid - 1, maxMid };
}

function crownJointY(geo: ReturnType<typeof geometry>, f: number, thickness: number) {
  // vertical position at the crown; f in [-1, 1] spans intrados..extrados
  return geo.crownY + f * thickness / 2;
}

function scan(geo: ReturnType<typeof geometry>, p: ArchParams, limit: number, nH = 90, nY = 30) {
  const W = geo.blocks.reduce((a, b) => a + b.weight, 0);
  let bestViol = Infinity;
  let best: { H: number; y0: number; res: ReturnType<typeof evaluate> } | null = null;
  const ok: number[] = [];
  for (let i = 0; i <= nH; i++) {
    const H = W * 0.005 * Math.pow(400, i / nH);
    let any = false;
    for (let k = 0; k <= nY; k++) {
      const f = -1 + (2 * k) / nY;
      const y0 = crownJointY(geo, f, p.thickness);
      const res = evaluate(geo, p, H, y0);
      const viol = Math.max(...res.ecc.map((e) => Math.abs(e) - limit));
      if (viol < bestViol) { bestViol = viol; best = { H, y0, res }; }
      if (viol <= 1e-6) any = true;
    }
    if (any) ok.push(H);
  }
  return { best: best!, bestViol, min: ok.length ? ok[0] : null, max: ok.length ? ok[ok.length - 1] : null };
}

/** Signed position of thrust point across a joint: 0 at centre, +1 at extrados, -1 at intrados. */
function jointCoord(j: Joint, pt: Pt): number {
  const half = Math.hypot(j.outer.x - j.inner.x, j.outer.y - j.inner.y) / 2 || 1;
  const dx = pt.x - j.c.x, dy = pt.y - j.c.y;
  return (dx * j.normal.x + dy * j.normal.y) / half;
}

export function analyze(p: ArchParams): ThrustResult {
  const geo = geometry(p);
  const sc = scan(geo, p, 1);
  const res = sc.best.res;
  const H = sc.best.H;
  const stable = sc.min !== null;
  const hinges: ThrustResult['hinges'] = [];
  if (!stable) {
    res.ecc.forEach((e, i) => {
      if (e > 0.97) hinges.push({ joint: i, side: 'extrados' });
      else if (e < -0.97) hinges.push({ joint: i, side: 'intrados' });
    });
  }
  const stableAt = (mult: number) => {
    const q = { ...p, thickness: p.thickness * mult };
    return scan(geometry(q), q, 1, 60, 20).min !== null;
  };
  let geometricFS: number;
  if (stable) {
    let lo = 1, hi = 1;
    while (hi < 8 && stableAt(1 / (hi * 1.5))) hi *= 1.5;
    hi = Math.min(hi * 1.5, 12);
    for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (stableAt(1 / mid)) lo = mid; else hi = mid; }
    geometricFS = lo;
  } else {
    let lo = 1, hi = 1;
    while (lo > 0.15 && !stableAt(1 / (lo / 1.5))) lo /= 1.5;
    lo = Math.max(lo / 1.5, 0.05);
    for (let i = 0; i < 16; i++) { const mid = (lo + hi) / 2; if (stableAt(1 / mid)) hi = mid; else lo = mid; }
    geometricFS = hi;
  }
  const spring = res.left[res.left.length - 1];
  return {
    joints: geo.joints, blocks: geo.blocks, centreline: geo.centreline, intrados: geo.intrados, extrados: geo.extrados,
    thrustLine: res.line,
    crownThrust: H, minThrust: sc.min, maxThrust: sc.max,
    springingThrust: spring ? spring.H : H, buttressForce: H - (spring ? spring.H : H),
    eccentricity: res.ecc, maxEccentricityRatio: Math.max(...res.ecc.map((e) => Math.abs(e))),
    withinMiddleThird: res.ecc.every((e) => Math.abs(e) <= 1 / 3 + 1e-6),
    stable, hinges, geometricFS,
    totalWeight: geo.blocks.reduce((a, b) => a + b.weight, 0),
    crownY: geo.crownY,
  };
}

/** Middle-third (kern) boundaries of the masonry band. */
export function kernLines(p: ArchParams) {
  const geo = geometry(p);
  const inner: Pt[] = [], outer: Pt[] = [];
  for (const j of geo.joints) {
    const hx = (j.outer.x - j.inner.x) / 2, hy = (j.outer.y - j.inner.y) / 2;
    outer.push({ x: j.c.x + hx / 3, y: j.c.y + hy / 3 });
    inner.push({ x: j.c.x - hx / 3, y: j.c.y - hy / 3 });
  }
  return { inner, outer };
}
