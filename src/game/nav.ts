// Маршрутизация по графу дорог, траектории полос, точки посадки и подсказки манёвров.
import { EDGES, NODES, RAIL_X, pointOn, type Edge, type V2 } from "./map";

export type Dir = 1 | -1;
export interface Leg {
  edge: number;
  dir: Dir;
}

export const laneOffset = (e: Edge) => (e.kind === "street" || e.kind === "road" ? 2.4 : 1.2);
export const trimAt = (nodeId: number) => (NODES[nodeId].edges.some((i) => EDGES[i].kind === "street" || EDGES[i].kind === "road") ? 8 : 4);
export const endNode = (l: Leg) => (l.dir > 0 ? EDGES[l.edge].b : EDGES[l.edge].a);
export const startNode = (l: Leg) => (l.dir > 0 ? EDGES[l.edge].a : EDGES[l.edge].b);

/** Ближайший участок дороги к точке */
export function project(p: V2) {
  let best = { edge: 0, s: 0, dist: Infinity, dx: 1, dz: 0 };
  for (const e of EDGES) {
    for (let k = 1; k < e.pts.length; k++) {
      const a = e.pts[k - 1];
      const b = e.pts[k];
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const l2 = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / l2));
      const d = Math.hypot(p.x - a.x - vx * t, p.z - a.z - vz * t);
      if (d < best.dist) {
        const l = Math.sqrt(l2);
        best = { edge: e.id, s: e.lens[k - 1] + t * l, dist: d, dx: vx / l, dz: vz / l };
      }
    }
  }
  return best;
}

export function headingDir(p: V2, heading: number): { edge: number; s: number; dist: number; dir: Dir } {
  const pr = project(p);
  const dot = Math.sin(heading) * pr.dx + Math.cos(heading) * pr.dz;
  return { edge: pr.edge, s: pr.s, dist: pr.dist, dir: dot >= 0 ? 1 : -1 };
}

/** направление въезда (atStart=false — выезда с конца участка) */
export function legTangent(l: Leg, atStart: boolean): V2 {
  const e = EDGES[l.edge];
  const s = (atStart ? l.dir > 0 : l.dir < 0) ? 0.1 : e.len - 0.1;
  const p = pointOn(e, s);
  return { x: p.dx * l.dir, z: p.dz * l.dir };
}

/** Угол поворота: >0 — направо, <0 — налево (радианы) */
export function turnAngle(a: V2, b: V2) {
  return Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z);
}

export interface Route {
  legs: Leg[];
  points: V2[];
  length: number;
  arrive: Dir;
}

export interface Target {
  edge: number;
  s: number;
}

/** Штрафы навигатора за пробки и аварии: ключ — направленный участок */
export const roadCost = new Map<number, number>();
export const legKey = (edge: number, dir: Dir) => edge * 2 + (dir > 0 ? 0 : 1);

/**
 * Дейкстра по направленным участкам. strict — без разворотов (кроме тупиков),
 * arrive — обязательное направление прибытия.
 */
export function findRoute(from: V2, heading: number, to: Target, strict = false, arrive?: Dir): Route {
  const start = headingDir(from, heading);
  const N = EDGES.length * 2;
  const id = (l: Leg) => l.edge * 2 + (l.dir > 0 ? 0 : 1);
  const leg = (k: number): Leg => ({ edge: k >> 1, dir: k & 1 ? -1 : 1 });
  const dist = new Array<number>(N).fill(Infinity); // стоимость до конца участка
  const prev = new Array<number>(N).fill(-1);
  const done = new Array<boolean>(N).fill(false);
  const goalEdge = EDGES[to.edge];
  const weight = (e: Edge) => (e.kind === "street" || e.kind === "road" ? 1 : e.kind === "yard" ? 1.35 : 1.25);

  let bestCost = Infinity;
  let bestPrev = -1;
  let bestDir: Dir = 1;

  for (const dir of [start.dir, -start.dir as Dir]) {
    const back = dir !== start.dir;
    if (back && strict) continue;
    const e = EDGES[start.edge];
    const k = id({ edge: start.edge, dir });
    dist[k] = (dir > 0 ? e.len - start.s : start.s) + (back ? 90 : 0);
    if (start.edge === to.edge && (to.s - start.s) * dir > -3 && (!arrive || arrive === dir)) {
      const c = Math.abs(to.s - start.s) + (back ? 90 : 0);
      if (c < bestCost) {
        bestCost = c;
        bestPrev = -1;
        bestDir = dir;
      }
    }
  }
  for (;;) {
    let u = -1;
    for (let k = 0; k < N; k++) if (!done[k] && dist[k] < Infinity && (u < 0 || dist[k] < dist[u])) u = k;
    if (u < 0 || dist[u] >= bestCost) break;
    done[u] = true;
    const lu = leg(u);
    const n = NODES[endNode(lu)];
    const tIn = legTangent(lu, false);
    for (const eid of n.edges) {
      const e = EDGES[eid];
      const dir: Dir = e.a === n.id ? 1 : -1;
      const lv: Leg = { edge: eid, dir };
      let pen = 0;
      if (eid === lu.edge) {
        if (n.edges.length > 1) pen = strict ? 5000 : 140;
      } else pen = Math.abs(turnAngle(tIn, legTangent(lv, true))) > 0.4 ? 6 : 0;
      if (eid === to.edge && (!arrive || arrive === dir)) {
        const c = dist[u] + pen + (dir > 0 ? to.s : goalEdge.len - to.s);
        if (c < bestCost) {
          bestCost = c;
          bestPrev = u;
          bestDir = dir;
        }
      }
      const v = id(lv);
      const nd = dist[u] + pen + e.len * weight(e) + (roadCost.get(v) ?? 0);
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
      }
    }
  }

  const legs: Leg[] = [{ edge: to.edge, dir: bestDir }];
  for (let u = bestPrev; u >= 0; u = prev[u]) legs.unshift(leg(u));
  const points = routePoints(legs, start.s, to.s);
  return { legs, points, length: polyLength(points), arrive: bestDir };
}

export function polyLength(p: V2[]) {
  let l = 0;
  for (let i = 1; i < p.length; i++) l += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
  return l;
}

/** Осевая полоса участка (смещена вправо по ходу), от s0 до s1 */
export function lanePoints(l: Leg, s0: number, s1: number, offset = laneOffset(EDGES[l.edge])): V2[] {
  const e = EDGES[l.edge];
  // s задаётся по ходу движения
  const real = (s: number) => (l.dir > 0 ? s : e.len - s);
  const stops = [s0];
  for (const L of e.lens) {
    const q = l.dir > 0 ? L : e.len - L;
    if (q > s0 + 0.3 && q < s1 - 0.3) stops.push(q);
  }
  stops.sort((a, b) => a - b);
  stops.push(Math.max(s1, s0 + 0.05));
  return stops.map((s, k) => {
    const probe = pointOn(e, real(k === 0 ? s + 0.02 : s - 0.02));
    const p = pointOn(e, real(s));
    return { x: p.x - probe.dz * l.dir * offset, z: p.z + probe.dx * l.dir * offset };
  });
}

/** Плавная дуга между концом одной полосы и началом следующей */
export function connector(p0: V2, t0: V2, p1: V2, t1: V2): V2[] {
  const cross = t0.x * t1.z - t0.z * t1.x;
  let c: V2;
  if (Math.abs(cross) > 0.25) {
    const k = ((p1.x - p0.x) * t1.z - (p1.z - p0.z) * t1.x) / cross;
    c = { x: p0.x + t0.x * k, z: p0.z + t0.z * k };
  } else if (t0.x * t1.x + t0.z * t1.z < 0) {
    // разворот
    const m = { x: (p0.x + p1.x) / 2 + t0.x * 9, z: (p0.z + p1.z) / 2 + t0.z * 9 };
    c = m;
  } else c = { x: (p0.x + p1.x) / 2, z: (p0.z + p1.z) / 2 };
  const out: V2[] = [];
  for (let k = 1; k < 10; k++) {
    const t = k / 10;
    const u = 1 - t;
    out.push({ x: u * u * p0.x + 2 * u * t * c.x + t * t * p1.x, z: u * u * p0.z + 2 * u * t * c.z + t * t * p1.z });
  }
  return out;
}

function routePoints(legs: Leg[], startS: number, goalS: number): V2[] {
  const out: V2[] = [];
  legs.forEach((l, k) => {
    const e = EDGES[l.edge];
    const along = (s: number) => (l.dir > 0 ? s : e.len - s);
    const first = k === 0;
    const last = k === legs.length - 1;
    const s0 = first ? along(startS) : Math.min(e.len / 2, trimAt(startNode(l)));
    const s1 = last ? along(goalS) : Math.max(e.len / 2, e.len - trimAt(endNode(l)));
    const pts = lanePoints(l, s0, Math.max(s0, s1));
    if (out.length > 1) {
      const a = out[out.length - 1];
      const t0 = legTangent(legs[k - 1], false);
      out.push(...connector(a, t0, pts[0], legTangent(l, true)));
    }
    out.push(...pts);
  });
  return out;
}

export interface Maneuver {
  kind: "left" | "right" | "straight" | "uturn" | "arrive";
  dist: number;
  street: string;
}

/** Следующий манёвр по маршруту */
export function nextManeuver(route: Route, from: V2): Maneuver {
  const { legs } = route;
  const first = EDGES[legs[0].edge];
  const pr = project(from);
  let d = legs[0].dir > 0 ? first.len - (pr.edge === first.id ? pr.s : 0) : pr.edge === first.id ? pr.s : first.len;
  for (let k = 1; k < legs.length; k++) {
    const a = legs[k - 1];
    const b = legs[k];
    const node = NODES[endNode(a)];
    const e = EDGES[b.edge];
    if (a.edge === b.edge) return { kind: "uturn", dist: d, street: e.name };
    const ang = turnAngle(legTangent(a, false), legTangent(b, true));
    if (node.edges.length > 1 && Math.abs(ang) > 0.6) return { kind: ang > 0 ? "right" : "left", dist: d, street: e.name };
    d += e.len;
  }
  return { kind: "arrive", dist: route.length, street: EDGES[legs[legs.length - 1].edge].name };
}

// ---------- точки посадки / высадки ----------
export interface Spot {
  edge: number;
  s: number;
  side: Dir; // сторона дороги относительно направления a→b (1 — справа)
  x: number;
  z: number;
  name: string;
}

/** Ставит точку у правого тротуара для тех, кто приезжает в направлении dir */
export function orientSpot(spot: Spot, dir: Dir) {
  const e = EDGES[spot.edge];
  const p = pointOn(e, spot.s);
  const off = e.kind === "street" || e.kind === "road" ? 3.6 : 1.7;
  spot.side = dir;
  spot.x = p.x - p.dz * dir * off;
  spot.z = p.z + p.dx * dir * off;
  return spot;
}

export function makeSpot(edge: number, s: number): Spot {
  const e = EDGES[edge];
  const house = 1 + (Math.round(s / 6 + edge * 3) % 60);
  return orientSpot({ edge, s, side: 1, x: 0, z: 0, name: `${e.name}, ${house}` }, 1);
}

const SPOT_EDGES = EDGES.filter((e) => {
  if (e.kind === "park" || e.kind === "road" || e.len < 24) return false;
  const a = e.pts[0];
  const b = e.pts[e.pts.length - 1];
  const overRiver = Math.min(a.z, b.z) < -30 && Math.max(a.z, b.z) > -30;
  const overRail = Math.min(a.x, b.x) < RAIL_X && Math.max(a.x, b.x) > RAIL_X && a.z === b.z;
  return !overRiver && !overRail;
});

export function randomSpot(rand = Math.random): Spot {
  const e = SPOT_EDGES[Math.floor(rand() * SPOT_EDGES.length)];
  return makeSpot(e.id, 11 + rand() * (e.len - 22));
}
