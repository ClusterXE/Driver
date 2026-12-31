// Построение города: рельеф, дороги, вода и мосты, железная дорога, кварталы, парки, светофоры.
import { decorateRoof } from "./roofdecor";
import * as THREE from "three";
import { GROUND, NO_TEX, isKay, model } from "./assets";
import { Builder, rgb, type RGB } from "./builder";
import { World, type Obstacle } from "./collision";
import {
  BOUNDS, CANAL, CANAL_BRIDGE_ROWS, COUNTRY, CROSSING_ROWS, EDGES, FOREST_A, NODES, POND, RAIL_X, RIVER, RIVER_BRIDGES,
  ROAD_HALF, onCarriageway, WALK, X, YARDS, Z, cellRect, groundHeight, height, isWater, pointOn, rng, zoneOf, type V2, type Zone,
} from "./map";
import { createDensifier } from "./density";
import { buildLandmarks, FERRIS } from "./landmarks";
import { LAUNCH_LOT, buildRoofBlocks, isRoofCell } from "./rooftops";
import { makeSpot, project, type Spot } from "./nav";
import { LOT_D, LOT_W, planVenues, type Lot } from "./venues";

export interface SignalVisuals {
  lamps: THREE.InstancedMesh;
  strips: THREE.InstancedMesh;
  info: { node: number; alongX: boolean }[];
}
export interface Barrier {
  z: number;
  arms: THREE.Group[];
  lights: THREE.MeshBasicMaterial;
  walls: { off?: boolean }[];
}
export interface Crosswalk {
  x: number;
  z: number;
  alongX: boolean; // направление дороги
  node: number; // перекрёсток со светофором или -1
}
export interface Anchor {
  x: number;
  z: number;
  kind: "plaza" | "park" | "forest" | "promenade" | "lot" | "curb" | "building";
  title: string;
}
export interface City {
  group: THREE.Group;
  world: World;
  signals: SignalVisuals;
  barriers: Barrier[];
  lampPool: THREE.MeshBasicMaterial;
  footprints: { x0: number; x1: number; z0: number; z1: number; tone: number }[];
  crosswalks: Crosswalk[];
  anchors: Anchor[];
  snowProps: THREE.Group;
  fountains: V2[];
  /** держат участки пустыми, пока расставляется декор */
  guards: Obstacle[];
  /** здания, в которые можно въехать */
  venues: Lot[];
  animate: (t: number, dt: number) => void;
}

// Заправка и сервис: у северного тротуара Парковой улицы
export const STATION: Spot = (() => {
  const pr = project({ x: 30, z: Z[4] });
  const s = makeSpot(pr.edge, pr.s);
  s.side = -1;
  s.x = 30;
  s.z = Z[4] - 3.6;
  s.name = "АЗС «Driver Fuel»";
  return s;
})();
export const STATION_PAD = { x0: 9, x1: 47, z0: 28, z1: Z[4] };

// Гараж: въезд с северной стороны той же улицы, на площади
export const GARAGE: Spot = (() => {
  const pr = project({ x: -47, z: Z[4] });
  const s = makeSpot(pr.edge, pr.s);
  s.side = -1;
  s.x = -47;
  s.z = Z[4] - 3.6;
  s.name = "Гараж «Driver»";
  return s;
})();
export const GARAGE_PAD = { x0: -53, x1: -41, z0: 39, z1: 48 };

const PAINT = rgb(0xe9e7df);
const YELLOW = rgb(0xf2b72c);
const STONE = rgb(0xb8b2a6);
const METAL = rgb(0x3c434d);

export function buildCity(): City {
  const b = new Builder();
  const world = new World();
  const rand = rng(20260);
  const extra = new THREE.Group();
  const footprints: City["footprints"] = [];
  const crosswalks: Crosswalk[] = [];
  const anchors: Anchor[] = [];
  const fountains: V2[] = [];
  const snowSpots: V2[] = [];
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];
  const H = Math.PI / 2;

  const streets = EDGES.filter((e) => e.kind === "street").map((e) => {
    const p = e.pts[0];
    const q = e.pts[e.pts.length - 1];
    return { x0: Math.min(p.x, q.x), x1: Math.max(p.x, q.x), z0: Math.min(p.z, q.z), z1: Math.max(p.z, q.z) };
  });
  const near = (x: number, z: number, d: number) => streets.some((s) => x > s.x0 - d && x < s.x1 + d && z > s.z0 - d && z < s.z1 + d);
  const paths = EDGES.filter((e) => e.kind === "yard" || e.kind === "park");
  const nearPath = (x: number, z: number, d: number) =>
    paths.some((e) => {
      for (let s = 0; s <= e.len; s += 2) {
        const p = pointOn(e, s);
        if (Math.abs(p.x - x) < d && Math.abs(p.z - z) < d) return true;
      }
      return false;
    });
  const riverDeck = (x: number, z: number) => z > RIVER.z0 - 4 && z < RIVER.z1 + 4 && RIVER_BRIDGES.some((i) => Math.abs(x - X[i]) < WALK);
  const canalDeck = (x: number, z: number) => x > CANAL.x0 - 4 && x < CANAL.x1 + 4 && CANAL_BRIDGE_ROWS.some((j) => Math.abs(z - Z[j]) < WALK);

  const zoneAt = (x: number, z: number): Zone | null => {
    let i = -1;
    let j = -1;
    for (let k = 0; k < X.length - 1; k++) if (x >= X[k] && x < X[k + 1]) i = k;
    for (let k = 0; k < Z.length - 1; k++) if (z >= Z[k] && z < Z[k + 1]) j = k;
    return i < 0 || j < 0 ? null : zoneOf(i, j);
  };

  // ---------- земля ----------
  const axis = (lo: number, hi: number, marks: number[]) => {
    const all = [lo, hi, ...marks];
    for (let v = lo; v < hi; v += 4) all.push(v);
    all.sort((p, q) => p - q);
    return all.filter((v, i) => v >= lo && v <= hi && (i === 0 || v - all[i - 1] > 0.25));
  };
  const xs = axis(BOUNDS.x0 - 60, BOUNDS.x1 + 60, [...X.flatMap((v) => [v - 8, v - 5, v + 5, v + 8]), CANAL.x0, CANAL.x1, CANAL.x0 - 4, CANAL.x1 + 4, ...[-8, -6, -4, -2, 2, 4, 6, 8].map((d) => POND.x + d), RAIL_X - 2.4, RAIL_X + 2.4]);
  const zs = axis(BOUNDS.z0 - 60, BOUNDS.z1 + 60, [...Z.flatMap((v) => [v - 8, v - 5, v + 5, v + 8]), ...[-8, -6, -4, -2, 0, 2, 4, 6, 8].map((d) => POND.z + d), RIVER.z0, RIVER.z1, RIVER.z0 - 4, RIVER.z1 + 4, CANAL.z0]);
  const gh = (x: number, z: number) => groundHeight(x, z);
  const surface = (x: number, z: number): { layer: number; color: RGB; y: number } | null => {
    if ((z > RIVER.z0 && z < RIVER.z1) || (x > CANAL.x0 && x < CANAL.x1 && z > CANAL.z0)) return null;
    if (riverDeck(x, z) || canalDeck(x, z)) return null;
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r - 0.5) return null;
    if (near(x, z, ROAD_HALF)) return { layer: GROUND.asphalt, color: [0.95, 0.97, 1.02], y: 0 };
    if (near(x, z, WALK)) return { layer: GROUND.sidewalk, color: [1.05, 1.03, 1], y: 0.14 };
    if (Math.abs(x - RAIL_X) < 2.4) return { layer: GROUND.gravel, color: [0.55, 0.52, 0.5], y: 0.1 };
    const zone = zoneAt(x, z);
    const y = 0.1;
    if (zone === "plaza") return { layer: GROUND.cobble, color: [1.15, 1.1, 1.05], y };
    if (zone === "gas") return { layer: GROUND.concrete, color: [1.1, 1.1, 1.15], y };
    if (zone === "industrial") return { layer: GROUND.concrete, color: [0.8, 0.8, 0.82], y };
    if (zone === "downtown") return { layer: GROUND.sidewalk, color: [0.82, 0.82, 0.86], y };
    if (zone === "forest") return { layer: GROUND.grass, color: [0.8, 1.0, 0.75], y };
    if (zone === "river") return { layer: GROUND.cobble, color: [1.2, 1.15, 1.05], y };
    return { layer: GROUND.grass, color: zone === null ? [0.95, 1.1, 0.85] : [1.25, 1.35, 1.05], y };
  };
  for (let a = 0; a < xs.length - 1; a++)
    for (let c = 0; c < zs.length - 1; c++) {
      const x0 = xs[a];
      const x1 = xs[a + 1];
      const z0 = zs[c];
      const z1 = zs[c + 1];
      const s = surface((x0 + x1) / 2, (z0 + z1) / 2);
      if (!s) continue;
      const { y, color, layer } = s;
      b.quad([x0, gh(x0, z0) + y, z0], [x0, gh(x0, z1) + y, z1], [x1, gh(x1, z1) + y, z1], [x1, gh(x1, z0) + y, z0], color, layer);
      // бортики там, где соседняя клетка ниже (видны только грани, смотрящие на камеру)
      const curb: RGB = [0.62, 0.62, 0.64];
      const right = a + 2 < xs.length ? surface((x1 + xs[a + 2]) / 2, (z0 + z1) / 2) : null;
      if (right && right.y < y) b.quad([x1, gh(x1, z1) + right.y, z1], [x1, gh(x1, z0) + right.y, z0], [x1, gh(x1, z0) + y, z0], [x1, gh(x1, z1) + y, z1], curb);
      const down = c + 2 < zs.length ? surface((x0 + x1) / 2, (z1 + zs[c + 2]) / 2) : null;
      if (down && down.y < y) b.quad([x0, gh(x0, z1) + down.y, z1], [x1, gh(x1, z1) + down.y, z1], [x1, gh(x1, z1) + y, z1], [x0, gh(x0, z1) + y, z1], curb);
    }

  // ---------- разметка ----------
  const mark = (x: number, z: number, along: V2, len: number, wid: number, color: RGB) => {
    const hx = along.x ? len / 2 : wid / 2;
    const hz = along.x ? wid / 2 : len / 2;
    const y = (px: number, pz: number) => height(px, pz) + 0.03;
    b.quad([x - hx, y(x - hx, z - hz), z - hz], [x - hx, y(x - hx, z + hz), z + hz], [x + hx, y(x + hx, z + hz), z + hz], [x + hx, y(x + hx, z - hz), z - hz], color);
  };
  const zebra = (x: number, z: number, alongX: boolean) => {
    for (let k = -4; k <= 4; k += 1.6) mark(alongX ? x : x + k, alongX ? z + k : z, alongX ? { x: 1, z: 0 } : { x: 0, z: 1 }, 2, 0.8, PAINT);
  };
  for (const e of EDGES) {
    if (e.kind !== "street") continue;
    const p = e.pts[0];
    const alongX = Math.abs(e.pts[1].z - p.z) < 0.1;
    const dir = alongX ? { x: 1, z: 0 } : { x: 0, z: 1 };
    for (let s = 10; s < e.len - 10; s += 5) {
      const q = pointOn(e, s);
      if (Math.abs(q.x - RAIL_X) < 4) continue;
      mark(q.x, q.z, dir, 2.4, 0.22, PAINT);
    }
    for (const [nodeId, s] of [[e.a, 6.2], [e.b, e.len - 6.2]] as const) {
      const n = NODES[nodeId];
      const count = n.edges.filter((i) => EDGES[i].kind === "street").length;
      if (count < 3 || (!n.signal && (nodeId + e.id) % 3 !== 0)) continue;
      const q = pointOn(e, s);
      zebra(q.x, q.z, alongX);
      crosswalks.push({ x: q.x, z: q.z, alongX, node: n.signal ? nodeId : -1 });
    }
    if (e.len > 50 && e.id % 4 === 1) {
      const q = pointOn(e, e.len / 2);
      if (Math.abs(q.x - RAIL_X) > 8 && !riverDeck(q.x, q.z)) {
        zebra(q.x, q.z, alongX);
        crosswalks.push({ x: q.x, z: q.z, alongX, node: -1 });
      }
    }
  }

  // ---------- дворовые проезды и аллеи ----------
  const ribbon = (pts: V2[], half: number, y: number, color: RGB, layer: number) => {
    for (let k = 1; k < pts.length; k++) {
      const p = pts[k - 1];
      const q = pts[k];
      const len = Math.hypot(q.x - p.x, q.z - p.z);
      const dx = (q.x - p.x) / len;
      const dz = (q.z - p.z) / len;
      const n = Math.max(1, Math.ceil(len / 4));
      for (let m = 0; m < n; m++) {
        const s0 = (len * m) / n - (m === 0 ? 0.6 : 0);
        const s1 = (len * (m + 1)) / n + (m === n - 1 ? 0.6 : 0);
        const mid = (s0 + s1) / 2;
        // аллеи не заезжают на проезжую часть
        if (half < 3 && color[0] > 1.2 && near(p.x + dx * mid, p.z + dz * mid, ROAD_HALF)) continue;
        const at = (s: number, o: number): [number, number, number] => {
          const x = p.x + dx * s - dz * o;
          const z = p.z + dz * s + dx * o;
          return [x, groundHeight(x, z) + y + (k % 2) * 0.004, z];
        };
        b.quad(at(s0, -half), at(s0, half), at(s1, half), at(s1, -half), color, layer);
      }
    }
  };
  for (const e of paths) {
    if (e.kind === "yard") ribbon(e.pts, 2.8, 0.17, [0.95, 0.95, 1], GROUND.asphalt);
    else ribbon(e.pts, 2.8, 0.17, [1.35, 1.2, 0.95], GROUND.gravel);
  }

  // ---------- вода, набережные, мосты ----------
  const waterMat = new THREE.MeshPhongMaterial({ color: 0x2f7fa8, specular: 0x99ccee, shininess: 60 });
  const pool = (x0: number, x1: number, z0: number, z1: number, y: number) => {
    const water = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), waterMat);
    water.rotation.x = -H;
    water.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
    water.receiveShadow = true;
    extra.add(water);
  };
  pool(BOUNDS.x0 - 60, BOUNDS.x1 + 60, RIVER.z0, RIVER.z1, -1.3);
  pool(CANAL.x0, CANAL.x1, CANAL.z0, BOUNDS.z1 + 60, -1.31);
  pool(POND.x - POND.r, POND.x + POND.r, POND.z - POND.r, POND.z + POND.r, -0.05);

  const wall = (x0: number, z0: number, x1: number, z1: number, rail: boolean) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.ceil(len / 6);
    const rot = Math.abs(x1 - x0) > Math.abs(z1 - z0) ? 0 : H;
    for (let k = 0; k < n; k++) {
      const x = x0 + ((x1 - x0) * (k + 0.5)) / n;
      const z = z0 + ((z1 - z0) * (k + 0.5)) / n;
      b.box(x, -2.2, z, len / n, 2.45 + gh(x, z), 0.7, STONE, GROUND.stone, rot);
      if (rail && !riverDeck(x, z) && !canalDeck(x, z)) {
        b.box(x, gh(x, z) + 0.25, z, 0.16, 0.95, 0.16, METAL);
        b.box(x, gh(x, z) + 1.15, z, len / n, 0.12, 0.12, METAL, NO_TEX, rot);
      }
    }
  };
  wall(BOUNDS.x0 - 60, RIVER.z0 - 0.3, BOUNDS.x1 + 60, RIVER.z0 - 0.3, true);
  wall(BOUNDS.x0 - 60, RIVER.z1 + 0.3, CANAL.x0, RIVER.z1 + 0.3, true);
  wall(CANAL.x1, RIVER.z1 + 0.3, BOUNDS.x1 + 60, RIVER.z1 + 0.3, true);
  wall(CANAL.x0 - 0.3, CANAL.z0, CANAL.x0 - 0.3, BOUNDS.z1 + 60, true);
  wall(CANAL.x1 + 0.3, CANAL.z0, CANAL.x1 + 0.3, BOUNDS.z1 + 60, true);

  // водные преграды
  {
    let from = BOUNDS.x0 - 10;
    for (const i of RIVER_BRIDGES) {
      world.box(from, X[i] - WALK + 0.3, RIVER.z0, RIVER.z1);
      from = X[i] + WALK - 0.3;
    }
    world.box(from, BOUNDS.x1 + 10, RIVER.z0, RIVER.z1);
    let zf = CANAL.z0;
    for (const j of CANAL_BRIDGE_ROWS) {
      world.box(CANAL.x0, CANAL.x1, zf, Z[j] - WALK + 0.3);
      zf = Z[j] + WALK - 0.3;
    }
    world.box(CANAL.x0, CANAL.x1, zf, BOUNDS.z1 + 10);
  }

  // пролёты мостов
  const deck = (alongZ: boolean, c: number, from: number, to: number, water0: number, water1: number, accent: RGB) => {
    const at = (s: number, o: number, lift: number): [number, number, number] => {
      const x = alongZ ? c + o : s;
      const z = alongZ ? s : c - o;
      return [x, height(alongZ ? c : s, alongZ ? s : c) + lift, z];
    };
    const n = Math.ceil((to - from) / 2);
    const strip = (s0: number, s1: number, o0: number, o1: number, lift: number, color: RGB, layer: number) => {
      // порядок вершин зависит от оси, чтобы нормаль смотрела вверх
      if (alongZ) b.quad(at(s0, o0, lift), at(s1, o0, lift), at(s1, o1, lift), at(s0, o1, lift), color, layer);
      else b.quad(at(s0, o1, lift), at(s0, o0, lift), at(s1, o0, lift), at(s1, o1, lift), color, layer);
    };
    for (let k = 0; k < n; k++) {
      const s0 = from + ((to - from) * k) / n;
      const s1 = from + ((to - from) * (k + 1)) / n;
      strip(s0, s1, -ROAD_HALF, ROAD_HALF, 0.005, [0.95, 0.97, 1.02], GROUND.asphalt);
      strip(s0, s1, -WALK, -ROAD_HALF, 0.14, [1.05, 1.03, 1], GROUND.sidewalk);
      strip(s0, s1, ROAD_HALF, WALK, 0.14, [1.05, 1.03, 1], GROUND.sidewalk);
      const sm = (s0 + s1) / 2;
      for (const o of [-WALK + 0.15, WALK - 0.15]) {
        const p = at(sm, o, 0);
        const overWater = sm > water0 - 2 && sm < water1 + 2;
        b.box(p[0], p[1] - (overWater ? 0.7 : 1.8), p[2], alongZ ? 0.35 : s1 - s0 + 0.05, overWater ? 0.95 : 2.05, alongZ ? s1 - s0 + 0.05 : 0.35, STONE, GROUND.stone);
        b.box(p[0], p[1] + 1.1, p[2], alongZ ? 0.18 : s1 - s0 + 0.05, 0.16, alongZ ? s1 - s0 + 0.05 : 0.18, accent);
        if (k % 2 === 0) b.box(p[0], p[1] + 0.2, p[2], 0.2, 0.95, 0.2, accent);
      }
    }
    // опоры и арки
    for (const f of [0.33, 0.67]) {
      const s = water0 + (water1 - water0) * f;
      const p = at(s, 0, 0);
      b.box(p[0], -3, p[2], alongZ ? WALK * 2 - 2 : 1.4, p[1] + 2.9, alongZ ? 1.4 : WALK * 2 - 2, STONE, GROUND.stone);
    }
  };
  RIVER_BRIDGES.forEach((i, k) => {
    deck(true, X[i], RIVER.z0 - 4, RIVER.z1 + 4, RIVER.z0, RIVER.z1, [rgb(0xb8412f), rgb(0x2f4b66), rgb(0xd8d2c4), rgb(0x3f6b52)][k % 4]);
    for (let s = RIVER.z0 - 2; s < RIVER.z1 + 2; s += 5) mark(X[i], s, { x: 0, z: 1 }, 2.4, 0.22, PAINT);
    if (k === 0 || k === 2) {
      // подвесные пилоны
      for (const side of [-1, 1])
        for (const z of [RIVER.z0 + 1, RIVER.z1 - 1]) {
          b.box(X[i] + side * (WALK + 0.1), -2, z, 1, 11, 1, rgb(0xc24a36));
          b.box(X[i] + side * (WALK + 0.1), 9, z, 1.4, 0.5, 1.4, rgb(0x8f2f22));
        }
      for (const side of [-1, 1]) b.box(X[i] + side * (WALK + 0.1), 8.3, (RIVER.z0 + RIVER.z1) / 2, 0.35, 0.35, RIVER.z1 - RIVER.z0 - 2, rgb(0xc24a36));
    }
  });
  for (const j of CANAL_BRIDGE_ROWS) deck(false, Z[j], CANAL.x0 - 4, CANAL.x1 + 4, CANAL.x0, CANAL.x1, METAL);
  // пешеходные мостики через канал
  for (const z of [28, 148]) {
    for (let x = CANAL.x0 - 1; x < CANAL.x1 + 1; x += 1.4) {
      const lift = Math.sin((Math.PI * (x - CANAL.x0 + 1)) / 14) * 1.3;
      b.box(x, 0.1 + lift, z, 1.45, 0.25, 3, rgb(0x9b6a43), GROUND.wood);
      for (const s of [-1.4, 1.4]) b.box(x, 0.3 + lift, z + s, 0.15, 1, 0.15, rgb(0x6d4729));
    }
  }

  // ---------- железная дорога ----------
  for (let z = BOUNDS.z0 - 40; z < BOUNDS.z1 + 40; z += 1.3) {
    if (!(z > RIVER.z0 && z < RIVER.z1)) b.box(RAIL_X, gh(RAIL_X, z) + 0.02, z, 3.6, 0.14, 0.55, rgb(0x6b4a35), GROUND.wood);
  }
  for (const s of [-1.1, 1.1]) b.box(RAIL_X + s, 0.15, (BOUNDS.z0 + BOUNDS.z1) / 2, 0.18, 0.2, BOUNDS.z1 - BOUNDS.z0 + 80, rgb(0x9aa3ad));
  // железнодорожный мост с фермами
  b.box(RAIL_X, -0.8, (RIVER.z0 + RIVER.z1) / 2, 4.6, 0.9, RIVER.z1 - RIVER.z0 + 1, METAL);
  for (const s of [-2.4, 2.4]) {
    for (let z = RIVER.z0; z <= RIVER.z1; z += 4) b.box(RAIL_X + s, 0, z, 0.3, 4.2, 0.3, rgb(0x7a3b2e));
    b.box(RAIL_X + s, 4.1, (RIVER.z0 + RIVER.z1) / 2, 0.35, 0.35, RIVER.z1 - RIVER.z0 + 0.4, rgb(0x7a3b2e));
  }
  const barriers: Barrier[] = [];
  {
    // ограждение путей
    const gaps = CROSSING_ROWS.map((j) => Z[j]);
    for (let z = BOUNDS.z0; z < BOUNDS.z1; z += 2.7) {
      if (gaps.some((g) => Math.abs(z - g) < WALK + 1.4) || (z > RIVER.z0 - 2 && z < RIVER.z1 + 2)) continue;
      for (const s of [-3.4, 3.4]) b.place("fenceIron", RAIL_X + s, 0.1, z, H, 1, 0.6);
    }
    let from = BOUNDS.z0;
    for (const g of [...gaps, RIVER.z0, BOUNDS.z1].sort((p, q) => p - q)) {
      const end = g === RIVER.z0 || g === BOUNDS.z1 ? g : g - WALK;
      if (end > from) for (const s of [-3.4, 3.4]) world.box(RAIL_X + s - 0.15, RAIL_X + s + 0.15, from, end);
      from = g === RIVER.z0 ? RIVER.z1 : g + WALK;
    }
    const lightGeo = new THREE.SphereGeometry(0.28, 8, 6);
    for (const z of gaps) {
      const lights = new THREE.MeshBasicMaterial({ color: 0x441111 });
      const br: Barrier = { z, arms: [], lights, walls: [] };
      for (const side of [-1, 1]) {
        // side -1: западный подъезд (движение на восток), правая сторона — юг
        const x = RAIL_X + side * 5;
        const zz = z - side * 5.6;
        b.box(x, 0, zz, 0.5, 2.2, 0.5, METAL);
        const arm = new THREE.Group();
        for (let k = 0; k < 5; k++) {
          const seg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 1.1), new THREE.MeshLambertMaterial({ color: k % 2 ? 0xffffff : 0xe0352b }));
          seg.position.z = side * (0.55 + k * 1.1);
          seg.castShadow = true;
          arm.add(seg);
        }
        arm.position.set(x, 1.3, zz);
        arm.rotation.x = -side * 1.45;
        extra.add(arm);
        br.arms.push(arm);
        const l = new THREE.Mesh(lightGeo, lights);
        l.position.set(x, 2.5, zz);
        extra.add(l);
        const w = world.box(x - 0.2, x + 0.2, Math.min(zz, zz + side * 5.4), Math.max(zz, zz + side * 5.4));
        w.off = true;
        br.walls.push(w);
      }
      barriers.push(br);
    }
  }

  // ---------- размещение объектов ----------
  const solidBox = (name: string, x: number, z: number, rot: number, scale = 1, sy = 1, shrink = 0.3, tint = 0xffffff) => {
    const f = b.footprint(name, x, z, rot, scale);
    const hs = [gh(f.x0, f.z0), gh(f.x1, f.z0), gh(f.x0, f.z1), gh(f.x1, f.z1)];
    const top = Math.max(...hs);
    const low = Math.min(...hs);
    if (top - low > 0.15) b.box((f.x0 + f.x1) / 2, low - 0.3, (f.z0 + f.z1) / 2, f.x1 - f.x0, top - low + 0.45, f.z1 - f.z0, STONE, GROUND.stone);
    b.place(name, x, top + (isKay(name) ? 0.1 : 0.12), z, rot, scale, sy, tint);
    world.box(f.x0 + shrink, f.x1 - shrink, f.z0 + shrink, f.z1 - shrink);
    footprints.push({ ...f, tone: sy > 1.25 ? 1 : 0 });
    return f;
  };
  const free = (f: { x0: number; x1: number; z0: number; z1: number }, pad = 0.4) => {
    if (world.overlaps(f.x0 - pad, f.x1 + pad, f.z0 - pad, f.z1 + pad)) return false;
    for (let x = f.x0; x <= f.x1 + 0.1; x += (f.x1 - f.x0) / 4)
      for (let z = f.z0; z <= f.z1 + 0.1; z += (f.z1 - f.z0) / 4)
        if (near(x, z, WALK - 0.1) || isWater(x, z) || nearPath(x, z, 3.6)) return false;
    return true;
  };
  const prop = (name: string, x: number, z: number, rot = 0, r = 0.4, scale = 1) => {
    if (x > -56 && x < -38 && z > 34 && z < 50) return false;
    if (near(x, z, 5.6) || isWater(x, z) || nearPath(x, z, 3.2)) return false;
    if (r > 0 && world.overlaps(x - r, x + r, z - r, z + r)) return false;
    b.place(name, x, gh(x, z) + 0.12, z, rot, scale);
    if (r > 0) world.circle(x, z, r);
    return true;
  };
  const trees = ["oak", "birch", "pine", "birch", "oak"];
  const tree = (x: number, z: number, kind = pick(trees), scale = 0.8 + rand() * 0.4) => {
    if (near(x, z, 6.5) || isWater(x, z) || nearPath(x, z, 4)) return;
    if (world.overlaps(x - 1, x + 1, z - 1, z + 1)) return;
    // пёстрая листва: осенние дубы и цветущие берёзы
    const r = rand();
    const tint = kind === "oak" && r < 0.22 ? 0xffb45a : kind === "birch" && r < 0.2 ? 0xffb3d1 : kind === "birch" && r < 0.35 ? 0xffe066 : 0xffffff;
    b.place(kind, x, gh(x, z), z, rand() * 6.28, scale, 1, tint);
    world.circle(x, z, 0.45);
  };

  // сервис: АЗС
  {
    const cx = 28;
    const cz = 40;
    b.flat(STATION_PAD.x0, STATION_PAD.x1, STATION_PAD.z0, Z[4] - 7.9, 0.13, [0.75, 0.77, 0.82], GROUND.concrete);
    for (const dx of [-9, 9])
      for (const dz of [-3.5, 3.5]) {
        b.box(cx + dx, 0, cz + dz, 0.5, 5, 0.5, rgb(0xd9dde3));
        world.circle(cx + dx, cz + dz, 0.35);
      }
    b.box(cx, 5, cz, 21, 0.8, 10, rgb(0xf4f5f7));
    b.box(cx, 5.2, cz, 21.2, 0.35, 10.2, YELLOW);
    for (const dx of [-4, 4]) {
      b.box(cx + dx, 0, cz, 1, 2, 0.8, rgb(0xd0342c));
      b.box(cx + dx, 2, cz, 1.1, 0.4, 0.9, rgb(0xf4f5f7));
      world.box(cx + dx - 0.5, cx + dx + 0.5, cz - 0.4, cz + 0.4);
    }
    solidBox("shop", cx, 19, 0);
    footprints.push({ x0: cx - 10, x1: cx + 10, z0: cz - 5, z1: cz + 5, tone: 2 });
  }

  // подъездная площадка гаража (само здание строится в venues.ts)
  b.flat(GARAGE_PAD.x0 - 1, GARAGE_PAD.x1 + 1, 48, Z[4] - 7.9, 0.15, [0.7, 0.72, 0.78], GROUND.concrete);
  for (let x = -5; x <= 5; x += 2) b.box(-47 + x, 0.16, 47.6, 1, 0.03, 0.4, YELLOW);
  // площадь с фонтаном
  const fountain = (x: number, z: number, r: number) => {
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * Math.PI * 2;
      b.box(x + Math.cos(a) * r, 0, z + Math.sin(a) * r, 0.6, 0.8, (r * 6.3) / 14, STONE, GROUND.stone, -a);
    }
    b.flat(x - r * 0.75, x + r * 0.75, z - r * 0.75, z + r * 0.75, 0.5, rgb(0x5cc2e0));
    b.box(x, 0, z, 0.9, 2.2, 0.9, STONE, GROUND.stone);
    b.cone(x, 2.2, z, 1.4, 0.4, 8, STONE);
    world.circle(x, z, r + 0.2);
    fountains.push({ x, z });
  };
  fountain(-32, 28, 4);
  anchors.push({ x: -28, z: 41, kind: "plaza", title: "на Тверской площади" }, { x: -18, z: 16, kind: "plaza", title: "на Тверской площади" });
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    prop(k % 2 ? "lamp" : "flowerbed", -32 + Math.cos(a) * 9, 28 + Math.sin(a) * 9, a, k % 2 ? 0.25 : 0);
    if (k % 3 === 0) prop("stationBench", -32 + Math.cos(a) * 12, 28 + Math.sin(a) * 12, -a + H, 0.6);
  }
  solidBox("mixedUse", -48, 15, 0);
  solidBox("shop", -16, 43, Math.PI);

  // платформа вокзала
  {
    b.box(RAIL_X - 5.4, 0, 28, 3.4, 0.55, 34, rgb(0xc9c6bf), GROUND.concrete);
    b.box(RAIL_X - 4, 0.55, 28, 0.3, 0.04, 34, YELLOW);
    world.box(RAIL_X - 7.1, RAIL_X - 3.7, 11, 45);
    for (let z = 16; z <= 40; z += 8) {
      b.box(RAIL_X - 6.3, 0.5, z, 0.25, 3.2, 0.25, METAL);
      b.place("stationBench", RAIL_X - 5.6, 0.55, z + 3, H);
    }
    b.box(RAIL_X - 5.6, 3.7, 28, 3.6, 0.3, 27, rgb(0x2f6b5a));
    solidBox("mixedUse", -109, 30, H);
  }

  // крыши занимают кварталы первыми; двор с трамплином оставляем пустым
  buildRoofBlocks(b, world, footprints);
  b.flat(LAUNCH_LOT.x0, LAUNCH_LOT.x1, LAUNCH_LOT.z0, LAUNCH_LOT.z1 + 1, 0.14, rgb(0xc3cad6), GROUND.concrete);
  for (let z = -104; z < -78; z += 4) b.flat(16, 18, z, z + 2, 0.17, YELLOW);
  const guards = [world.box(LAUNCH_LOT.x0, LAUNCH_LOT.x1, LAUNCH_LOT.z0, LAUNCH_LOT.z1), world.box(39.5, 46, -103, -78)];
  // здания с интерьерами занимают участки раньше жилой застройки
  const venues = planVenues(free, gh, (r) => {
    // стены и интерьер непроезжие, площадка перед воротами свободна
    world.box(r.x0, r.x1, r.z0, r.z1 - 1.9);
    guards.push(world.box(r.x0, r.x1, r.z1 - 1.9, r.z1 + 3));
    // со стороны камеры рядом ничего не строим, чтобы интерьер было видно
    guards.push(world.box(r.x1 + 0.1, r.x1 + 7, r.z0 + 2, r.z1));
    footprints.push({ ...r, tone: 2 });
    const y = Math.max(gh(r.x0, r.z0), gh(r.x1, r.z0), gh(r.x0, r.z1), gh(r.x1, r.z1));
    b.flat(r.x0, r.x1, r.z0, r.z1, y + 0.13, [0.78, 0.8, 0.85], GROUND.concrete);
  });
  const dense = createDensifier({ b, world, rand, ground: gh, free, footprints, prop, tree: (x, z) => tree(x, z) });

  // достопримечательности ставятся раньше домов, чтобы занять свои участки
  const animate = buildLandmarks({ extra, world, footprints, ground: gh, free });

  // жилые и деловые кварталы
  const facades = [0xffffff, 0xffffff, 0xffffff, 0xffe0cc, 0xdcf2e0, 0xd8eaff, 0xeadfff, 0xfff0c4, 0xffdbe2];
  const houses = ["bungalow", "ranch", "cubic", "house1F"];
  const fillRect = (zone: Zone, x0: number, x1: number, z0: number, z1: number) => {
    const sides = [
      { rot: 0, len: x1 - x0, at: (s: number, d: number) => ({ x: x0 + s, z: z1 - d }) },
      { rot: H, len: z1 - z0, at: (s: number, d: number) => ({ x: x1 - d, z: z0 + s }) },
      { rot: Math.PI, len: x1 - x0, at: (s: number, d: number) => ({ x: x0 + s, z: z0 + d }) },
      { rot: -H, len: z1 - z0, at: (s: number, d: number) => ({ x: x0 + d, z: z0 + s }) },
    ];
    sides.forEach((side) => {
      let s = 0.5;
      while (s < side.len - 6) {
        let name: string;
        let scale = 1;
        let sy = 1;
        if (zone === "suburb") name = pick(houses);
        else if (zone === "oldtown") name = pick(["mixedUse", "shop", "house1F", "building_A", "building_B", "mixedUse"]);
        else if (zone === "downtown") {
          name = pick(["building_C", "building_D", "building_E", "building_F", "mixedUse", "building_G"]);
          sy = name === "mixedUse" ? 1.3 + rand() * 0.4 : 0.85 + rand() * 0.6;
        } else {
          name = pick(["building_G", "building_H", "shop", "building_H"]);
          sy = 0.8 + rand() * 0.3;
        }
        if (x1 - x0 < 24 || z1 - z0 < 24) scale = name === "building_A" || isKay(name) ? 1 : 0.82;
        const probe = b.footprint(name, 0, 0, side.rot, scale);
        const w = side.rot === 0 || side.rot === Math.PI ? probe.x1 - probe.x0 : probe.z1 - probe.z0;
        const d = side.rot === 0 || side.rot === Math.PI ? probe.z1 - probe.z0 : probe.x1 - probe.x0;
        const setback = zone === "suburb" ? 2.2 : 0.3;
        const c = side.at(s + w / 2, d / 2 + setback);
        const f = b.footprint(name, c.x, c.z, side.rot, scale);
        if (s + w <= side.len && f.x0 >= x0 - 0.6 && f.x1 <= x1 + 0.6 && f.z0 >= z0 - 0.6 && f.z1 <= z1 + 0.6 && free(f, 0.2)) {
          solidBox(name, c.x, c.z, side.rot, scale, sy, 0.3, pick(facades));
          const front = side.at(s + w / 2, 0.4);
          if (zone === "suburb") {
            for (let q = -1; q <= 1; q += 2) {
              const fp = side.at(s + w / 2 + q * (w / 2 - 1.4), 0.5);
              prop("fenceWhite", fp.x, fp.z, side.rot, 0);
            }
            if (rand() < 0.6) prop("mailbox", front.x, front.z, side.rot, 0.3);
            if (rand() < 0.25) prop("bike", front.x + 2, front.z + 2, rand() * 6, 0);
          } else if (zone === "oldtown") {
            if (rand() < 0.4) prop(pick(["trashCan", "bushRound", "stationBench", "hydrant"]), front.x, front.z, side.rot, 0.35);
          } else if (zone === "industrial" && rand() < 0.5) prop(pick(["dumpster", "box_A", "box_B"]), front.x, front.z, rand() * 6, 0.9);
          if (isKay(name) && rand() < (zone === "downtown" ? 0.85 : 0.45))
            decorateRoof(b, c.x, gh(c.x, c.z) + model(name).box.max.y * 5 * sy * scale + 0.08, c.z, f.x1 - f.x0, f.z1 - f.z0, rand);
          s += w + (zone === "suburb" ? 2.5 : 0.8);
        } else s += 3;
      }
    });
    dense.infill(zone, x0, x1, z0, z1);
    // внутренняя часть квартала
    for (let n = 0; n < ((x1 - x0) * (z1 - z0)) / 28; n++) {
      const x = x0 + 2 + rand() * (x1 - x0 - 4);
      const z = z0 + 2 + rand() * (z1 - z0 - 4);
      if (zone === "industrial") {
        const r = rand();
        if (r < 0.3) prop("box_A", x, z, rand() * 6, 1.1);
        else if (r < 0.45) prop("dumpster", x, z, H * Math.floor(rand() * 4), 1.2);
        else if (r < 0.55) prop("van", x, z, H * Math.floor(rand() * 4), 2.2);
        else if (r < 0.65) prop("wall", x, z, H * Math.floor(rand() * 2), 1.2);
      } else {
        const r = rand();
        if (r < 0.45) tree(x, z);
        else if (r < 0.6) prop("bushRound", x, z, rand() * 6, 0.5);
        else if (r < 0.66) prop("picnic", x, z, rand() * 6, 1);
        else if (r < 0.72) prop("flowerbed", x, z, rand() * 6, 0);
        else if (r < 0.77 && zone === "suburb") prop("compact", x, z, H * Math.floor(rand() * 4), 1.8);
      }
    }
  };
  // детские площадки во дворах
  const playground = (x: number, z: number) => {
    if (!free({ x0: x - 3.5, x1: x + 3.5, z0: z - 3.5, z1: z + 3.5 }, 0)) return false;
    const y = gh(x, z) + 0.1;
    b.flat(x - 3.5, x + 3.5, z - 3.5, z + 3.5, y + 0.03, rgb(0xd9a066), GROUND.gravel);
    for (const s of [-1.6, 1.6]) b.box(x + s, y, z - 1.5, 0.2, 2.4, 0.2, rgb(0x2f80ed));
    b.box(x, y + 2.3, z - 1.5, 3.4, 0.2, 0.2, rgb(0xeb5757));
    b.box(x - 0.5, y + 0.7, z - 1.5, 0.6, 0.12, 0.3, YELLOW);
    b.box(x + 1.5, y, z + 1.5, 1, 1.4, 1, rgb(0x27ae60));
    b.box(x + 0.2, y + 0.55, z + 1.5, 2, 0.15, 0.7, YELLOW);
    b.cone(x + 1.5, y + 1.4, z + 1.5, 0.9, 0.8, 4, rgb(0xeb5757));
    world.box(x - 1.8, x + 2, z - 1.7, z - 1.3);
    world.box(x + 1, x + 2, z + 1, z + 2);
    return true;
  };
  for (const y of YARDS) {
    const r = cellRect(y.i, y.j);
    const cx = (r.x0 + r.x1) / 2;
    const cz = (r.z0 + r.z1) / 2;
    for (const [dx, dz] of [[8, -8], [-8, -8], [8, 8], [-8, 8], [11, -11], [-11, 11]]) if (playground(cx + dx, cz + dz)) break;
  }

  for (let i = 0; i < X.length - 1; i++)
    for (let j = 0; j < Z.length - 1; j++) {
      const zone = zoneOf(i, j);
      if (zone === "park" || zone === "plaza" || zone === "gas" || zone === "river" || zone === "forest") continue;
      const x0 = X[i] + 8.6;
      const x1 = X[i + 1] - 8.6;
      const z0 = Z[j] + 8.6;
      const z1 = Z[j + 1] - 8.6;
      if (isRoofCell(i, j)) continue;
      if (i === 5 && j >= 3) {
        // канал делит квартал
        fillRect(zone, x0, CANAL.x0 - 4, z0, z1);
        fillRect(zone, CANAL.x1 + 4, x1, z0, z1);
      } else if (i === 2) {
        fillRect(zone, x0, RAIL_X - 8, z0, z1);
        fillRect(zone, RAIL_X + 5, x1, z0, z1);
      } else fillRect(zone, x0, x1, z0, z1);
    }
  dense.sidewalks();
  // водонапорные башни
  for (const [x, z] of [[-105, -96], [-78, 90]]) if (prop("watertower", x, z, 0, 2.4)) footprints.push({ x0: x - 3, x1: x + 3, z0: z - 3, z1: z + 3, tone: 1 });

  // центральный парк
  {
    for (let k = 0; k < 40; k++) {
      const a = (k / 40) * Math.PI * 2;
      b.box(POND.x + Math.cos(a) * POND.r, -1.6, POND.z + Math.sin(a) * POND.r, 0.9, 1.95, (POND.r * 6.3) / 40, STONE, GROUND.stone, -a);
    }
    world.circle(POND.x, POND.z, POND.r + 0.3);
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * Math.PI * 2;
      const x = POND.x + Math.cos(a) * 24;
      const z = POND.z + Math.sin(a) * 24;
      prop(k % 3 === 0 ? "lamp" : k % 3 === 1 ? "stationBench" : "flowerbed", x, z, -a - H, k % 3 === 2 ? 0 : 0.35);
    }
    for (let n = 0; n < 420; n++) {
      const x = -54 + rand() * 100;
      const z = 66 + rand() * 100;
      if (Math.hypot(x - POND.x, z - POND.z) < 27) continue;
      if (Math.hypot(x - FERRIS.x, z - FERRIS.z) < 11) continue;
      if (Math.hypot(x + 34, z - 150) < 11 || Math.hypot(x - 32, z - 82) < 11) continue; // лужайки для событий
      if (n % 9 === 0) prop("bushRound", x, z, rand() * 6, 0.5);
      else if (n % 13 === 0) prop("picnic", x, z, rand() * 6, 1);
      else if (n % 17 === 0) prop("flowerbed", x, z, rand() * 6, 0);
      else if (n % 2) tree(x, z);
    }
    for (let x = -52; x <= 44; x += 2.6) {
      prop("hedge", x, 65.5, 0, 0);
      prop("hedge", x, 166.5, 0, 0);
    }
    // беседка
    const gx = -34;
    const gz = 92;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      b.box(gx + Math.cos(a) * 3, 0, gz + Math.sin(a) * 3, 0.3, 3.2, 0.3, rgb(0xf4f1ea));
      world.circle(gx + Math.cos(a) * 3, gz + Math.sin(a) * 3, 0.25);
    }
    b.cone(gx, 3.2, gz, 4.2, 2.2, 6, rgb(0x2f6b5a), rgb(0x3f8570));
    anchors.push({ x: -34, z: 150, kind: "park", title: "в Центральном парке" }, { x: 32, z: 82, kind: "park", title: "в Центральном парке" });
  }
  // лесопарк
  for (let n = 0; n < 330; n++) {
    const x = X[6] + 8 + rand() * 44;
    const z = Z[0] + 8 + rand() * 96;
    if (Math.hypot(x - 144, z - FOREST_A.z - 30) < 10) continue;
    if (n % 11 === 0) prop("picnic", x, z, rand() * 6, 1);
    else tree(x, z, n % 3 ? "pine" : "birch");
  }
  anchors.push({ x: 144, z: -120, kind: "forest", title: "в лесопарке" });
  // набережные
  for (let x = BOUNDS.x0 + 6; x < BOUNDS.x1 - 6; x += 7) {
    if (riverDeck(x - 3, -50) || riverDeck(x + 3, -50) || Math.abs(x - RAIL_X) < 6) continue;
    const k = Math.round(x / 7);
    prop(k % 4 === 0 ? "lamp" : k % 4 === 1 ? "stationBench" : k % 4 === 2 ? "birch" : "flowerbed", x, RIVER.z0 - 3.2, 0, k % 4 === 3 ? 0 : 0.35, k % 4 === 2 ? 0.7 : 1);
    prop(k % 3 === 0 ? "lamp" : k % 3 === 1 ? "oak" : "bushRound", x + 3, RIVER.z1 + 4, 0, 0.35, k % 3 === 1 ? 0.65 : 1);
  }
  for (const x of [-204, -148, 28, 156]) anchors.push({ x, z: RIVER.z0 - 8, kind: "promenade", title: "на набережной" });
  anchors.push({ x: 75, z: -14, kind: "promenade", title: "у канала" }, { x: -106, z: 100, kind: "lot", title: "в промзоне" }, { x: -76, z: -100, kind: "lot", title: "у вокзала" });

  // границы: лес вокруг города и стена
  for (let n = 0; n < 900; n++) {
    const side = n % 4;
    const t = rand();
    const off = 3 + rand() * 30;
    const x = side < 2 ? BOUNDS.x0 - 20 + t * (BOUNDS.x1 - BOUNDS.x0 + 40) : side === 2 ? BOUNDS.x0 - off + 2 : BOUNDS.x1 + off - 2;
    const z = side >= 2 ? BOUNDS.z0 - 20 + t * (BOUNDS.z1 - BOUNDS.z0 + 40) : side === 0 ? BOUNDS.z0 - off + 2 : BOUNDS.z1 + off - 2;
    if (near(x, z, 9) || isWater(x, z) || Math.abs(x - RAIL_X) < 5 || (x > BOUNDS.x1 - 12 && Math.abs(z) < 13)) continue;
    b.place(side % 2 ? "pine" : "oak", x, gh(x, z), z, rand() * 6, 0.9 + rand() * 0.6);
  }
  world.box(BOUNDS.x0 - 20, BOUNDS.x0, BOUNDS.z0, BOUNDS.z1);
  // в восточной стене — выезд на загородное шоссе
  world.box(BOUNDS.x1, BOUNDS.x1 + 8, BOUNDS.z0, -9);
  world.box(BOUNDS.x1, BOUNDS.x1 + 8, 9, BOUNDS.z1);
  world.box(COUNTRY.x0 + 8, COUNTRY.x1, COUNTRY.z0 - 10, COUNTRY.z0);
  world.box(COUNTRY.x0 + 8, COUNTRY.x1, COUNTRY.z1, COUNTRY.z1 + 10);
  world.box(COUNTRY.x1, COUNTRY.x1 + 10, COUNTRY.z0, COUNTRY.z1);
  world.box(BOUNDS.x0, BOUNDS.x1, BOUNDS.z0 - 20, BOUNDS.z0);
  world.box(BOUNDS.x0, BOUNDS.x1, BOUNDS.z1, BOUNDS.z1 + 20);

  // ---------- уличное освещение и мелочи ----------
  const poolGeo = new THREE.CircleGeometry(5, 20).rotateX(-H);
  const pools: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  for (const e of EDGES) {
    if (e.kind !== "street") continue;
    const alongX = Math.abs(e.pts[1].z - e.pts[0].z) < 0.1;
    let side = e.id % 2 ? 1 : -1;
    for (let s = 12; s < e.len - 8; s += 22) {
      side = -side;
      const p = pointOn(e, s);
      const x = p.x - p.dz * side * 6.9;
      const z = p.z + p.dx * side * 6.9;
      // у ворот гаража тротуар пустой
      const gate = (px: number, pz: number) => px > GARAGE_PAD.x0 - 2 && px < GARAGE_PAD.x1 + 2 && pz > 44 && pz < Z[4];
      const door = (px: number, pz: number) => venues.some((v) => Math.abs(px - v.x) < 5 && pz > v.z + LOT_D / 2 - 1 && pz < v.street);
      if (Math.abs(x - RAIL_X) < 9 || isWater(x, z) || gate(x, z) || door(x, z)) continue;
      const rot = alongX ? (side > 0 ? Math.PI : 0) : side > 0 ? -H : H;
      const zone = zoneAt(x, z);
      const classic = zone === "oldtown" || zone === "plaza" || zone === "suburb" || zone === "park";
      b.place(classic ? "lamp" : "streetlight", x, height(x, z) + 0.14, z, rot);
      world.circle(x, z, 0.22);
      dummy.position.set(p.x - p.dz * side * 4.4, height(p.x, p.z) + 0.06, p.z + p.dx * side * 4.4);
      dummy.updateMatrix();
      pools.push(dummy.matrix.clone());
      const q = pointOn(e, s + 8);
      const qx = q.x - q.dz * side * 6.8;
      const qz = q.z + q.dx * side * 6.8;
      if (rand() < 0.45 && !onCarriageway(qx, qz, 0.8) && !gate(qx, qz) && !venues.some((v) => Math.abs(qx - v.x) < LOT_W / 2 && qz > v.z && qz < v.street) && !isWater(qx, qz) && !riverDeck(qx, qz) && !canalDeck(qx, qz) && Math.abs(qx - RAIL_X) > 9) {
        const item = pick(["hydrant", "trashCan", "mailbox", "bushRound", "stationBench", "birch"]);
        b.place(item, qx, height(qx, qz) + 0.14, qz, rot, item === "birch" ? 0.65 : 1);
        world.circle(qx, qz, 0.35);
      }
      if (rand() < 0.3) b.place("manhole", q.x + 1.5, height(q.x + 1.5, q.z + 1.5) + 0.02, q.z + 1.5);
    }
  }
  const lampPool = new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xffc46b, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const poolMesh = new THREE.InstancedMesh(poolGeo, lampPool, pools.length);
  pools.forEach((m, i) => poolMesh.setMatrixAt(i, m));
  poolMesh.frustumCulled = false;
  extra.add(poolMesh);
  // знаки «стоп» у дворов
  for (const e of paths) {
    if (e.kind !== "yard") continue;
    const p = pointOn(e, 9);
    prop("stop", p.x - p.dz * 3.4, p.z + p.dx * 3.4, Math.atan2(-p.dx, -p.dz), 0.2);
  }

  // ---------- светофоры ----------
  const info: SignalVisuals["info"] = [];
  const heads: THREE.Vector3[] = [];
  const strips: { x: number; z: number; alongX: boolean }[] = [];
  for (const n of NODES) {
    if (!n.signal) continue;
    for (const id of n.edges) {
      const e = EDGES[id];
      if (e.kind !== "street") continue;
      const t = pointOn(e, e.a === n.id ? 3 : e.len - 3);
      const d = { x: Math.sign(Math.round(n.x - t.x)), z: Math.sign(Math.round(n.z - t.z)) };
      const x = n.x - d.x * 8 - d.z * 6;
      const z = n.z - d.z * 8 + d.x * 6;
      b.box(x, 0, z, 0.3, 3.4, 0.3, METAL);
      b.box(x, 3.3, z, 0.8, 2.3, 0.8, rgb(0x171a20));
      b.box(x, 5.6, z, 1, 0.15, 1, METAL);
      world.circle(x, z, 0.3);
      info.push({ node: n.id, alongX: d.x !== 0 });
      heads.push(new THREE.Vector3(x, 3.4, z));
      strips.push({ x: n.x - d.x * 8 - d.z * 2.4, z: n.z - d.z * 8 + d.x * 2.4, alongX: d.x !== 0 });
    }
  }
  const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.9, 0.55, 0.9), new THREE.MeshBasicMaterial(), heads.length * 3);
  heads.forEach((h, i) => {
    for (let k = 0; k < 3; k++) {
      dummy.position.set(h.x, h.y + 1.7 - k * 0.72, h.z);
      dummy.updateMatrix();
      lamps.setMatrixAt(i * 3 + k, dummy.matrix);
      lamps.setColorAt(i * 3 + k, new THREE.Color(0x222222));
    }
  });
  const stripMesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-H),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false }),
    strips.length,
  );
  strips.forEach((s, i) => {
    dummy.position.set(s.x, 0.05, s.z);
    dummy.scale.set(s.alongX ? 0.55 : 4.4, 1, s.alongX ? 4.4 : 0.55);
    dummy.updateMatrix();
    stripMesh.setMatrixAt(i, dummy.matrix);
    stripMesh.setColorAt(i, new THREE.Color(0xffffff));
  });
  lamps.frustumCulled = stripMesh.frustumCulled = false;
  extra.add(lamps, stripMesh);

  // ---------- снежные украшения (видны зимой) ----------
  const snowProps = new THREE.Group();
  snowSpots.push(
    { x: -30, z: 140 }, { x: 28, z: 90 }, { x: -44, z: 22 }, { x: -22, z: 38 }, { x: 140, z: -110 },
    { x: -200, z: 30 }, { x: -150, z: -100 }, { x: 20, z: -54 }, { x: -140, z: -54 }, { x: 40, z: 130 },
  );
  const snowMat = new THREE.MeshLambertMaterial({ color: 0xf7fbff });
  const dark = new THREE.MeshLambertMaterial({ color: 0x222222 });
  const orange = new THREE.MeshLambertMaterial({ color: 0xf2760f });
  for (const s of snowSpots) {
    const man = new THREE.Group();
    [[0.85, 0.7], [0.6, 1.85], [0.42, 2.7]].forEach(([r, y]) => {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), snowMat);
      m.position.y = y;
      m.castShadow = true;
      man.add(m);
    });
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.45, 8), dark);
    hat.position.y = 3.2;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.5, 6), orange);
    nose.position.set(0.3, 2.7, 0.3);
    nose.rotation.set(H, 0, -H / 2);
    man.add(hat, nose);
    man.position.set(s.x, gh(s.x, s.z), s.z);
    snowProps.add(man);
  }
  // сугробы вдоль тротуаров
  const drift = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), snowMat, 420);
  for (let i = 0; i < 420; i++) {
    const e = EDGES[Math.floor(rand() * EDGES.length)];
    const p = pointOn(e, 9 + rand() * Math.max(1, e.len - 18));
    const o = (rand() < 0.5 ? -1 : 1) * (e.kind === "street" ? 5.7 : 3.4);
    const x = p.x - p.dz * o;
    const z = p.z + p.dx * o;
    dummy.position.set(x, isWater(x, z) ? -9 : height(x, z) + 0.1, z);
    dummy.rotation.set(0, rand() * 6, 0);
    dummy.scale.set(0.6 + rand() * 0.9, 0.25 + rand() * 0.25, 0.6 + rand() * 0.9);
    dummy.updateMatrix();
    drift.setMatrixAt(i, dummy.matrix);
  }
  drift.frustumCulled = false;
  snowProps.add(drift);
  snowProps.visible = false;
  extra.add(snowProps);

  const group = b.build();
  group.add(extra);
  return { group, world, signals: { lamps, strips: stripMesh, info }, barriers, lampPool, footprints, crosswalks, anchors, snowProps, fountains, guards, venues, animate };
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, "rgba(255,255,255,1)");
  gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
