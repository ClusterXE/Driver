// Данные карты: граф дорог, вода, железная дорога, парки, дворы и рельеф. Без three.js.

export type V2 = { x: number; z: number };

export const X = [-232, -176, -120, -64, 0, 56, 128, 188];
export const Z = [-180, -124, -68, 0, 56, 120, 176];
export const ROAD_HALF = 5;
export const WALK = 8; // край тротуара от оси дороги
export const BOUNDS = { x0: -242, x1: 198, z0: -190, z1: 186 };
/** загород к востоку от города */
export const COUNTRY = { x0: 198, x1: 640, z0: -190, z1: 320 };
/** деревянные мосты через загородную часть реки */
export const WILD_BRIDGES = [330, 560];
/** холмы северной и южной части загорода: [x, z, радиус, высота] */
const HILLS: [number, number, number, number][] = [
  [390, -100, 46, 5], [272, -130, 40, 4], [510, -70, 36, 3.5], [620, -150, 50, 7], [240, -200, 50, 6], [470, -185, 44, 5],
  [610, 245, 55, 6], [460, 225, 40, 3.5], [345, 255, 36, 3], [300, 320, 60, 7], [480, 330, 55, 6], [650, 130, 34, 4],
];
export const RIVER = { z0: -46, z1: -22 };
export const CANAL = { x0: 86, x1: 98, z0: -22 };
export const RAIL_X = -92;
export const CROSSING_ROWS = [0, 2, 3, 5];
export const RIVER_BRIDGES = [1, 3, 4, 6];
export const CANAL_BRIDGE_ROWS = [3, 5, 6];
export const POND = { x: 0, z: 118, r: 10 };

export function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export const smooth = (a: number, b: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Высота рельефа без мостов */
export function groundHeight(x: number, z: number) {
  let hills = 0;
  if (x > 215 && (z < -52 || z > 172))
    for (const [hx, hz, r, h] of HILLS) {
      const d = Math.hypot(x - hx, z - hz) / r;
      if (d < 1) hills += h * (1 - d * d) ** 2;
    }
  if (hills) hills *= smooth(215, 250, x) * (z < 0 ? smooth(-52, -72, z) : smooth(172, 196, z));
  return hills + 9 * smooth(-128, -205, x) * smooth(-76, -150, z) + 6 * smooth(132, 186, x) * smooth(16, 110, z) * (1 - smooth(192, 224, x));
}

/** Высота проезжей поверхности (с учётом арок мостов) */
export function height(x: number, z: number) {
  let h = groundHeight(x, z);
  if (z > RIVER.z0 - 4 && z < RIVER.z1 + 4 && RIVER_BRIDGES.some((i) => Math.abs(x - X[i]) <= WALK + 0.5)) {
    h += 2 * Math.sin((Math.PI * (z - (RIVER.z0 - 4))) / (RIVER.z1 - RIVER.z0 + 8));
  }
  if (x > CANAL.x0 - 4 && x < CANAL.x1 + 4 && CANAL_BRIDGE_ROWS.some((j) => Math.abs(z - Z[j]) <= WALK + 0.5)) {
    h += 1.1 * Math.sin((Math.PI * (x - (CANAL.x0 - 4))) / (CANAL.x1 - CANAL.x0 + 8));
  }
  return h;
}

export type EdgeKind = "street" | "yard" | "park" | "road";

export interface Node {
  id: number;
  x: number;
  z: number;
  edges: number[];
  signal: boolean;
}

export interface Edge {
  id: number;
  a: number;
  b: number;
  kind: EdgeKind;
  pts: V2[];
  lens: number[];
  len: number;
  name: string;
  /** грунтовый просёлок */
  dirt?: boolean;
}

export const NODES: Node[] = [];
export const EDGES: Edge[] = [];

const STREETS_H = ["Холмовая", "Садовая", "Набережная", "Речная", "Парковая", "Мира", "Южная"];
const STREETS_V = ["Западная", "Кленовая", "Вокзальная", "Тверская", "Центральный пр.", "Канальная", "Победы", "Восточная"];
const SIGNALS: [number, number][] = [[1, 3], [3, 3], [4, 3], [3, 2], [6, 3], [1, 5]];

function node(x: number, z: number): number {
  const found = NODES.find((n) => Math.abs(n.x - x) < 0.5 && Math.abs(n.z - z) < 0.5);
  if (found) return found.id;
  const n: Node = { id: NODES.length, x, z, edges: [], signal: false };
  NODES.push(n);
  return n.id;
}

function addEdge(kind: EdgeKind, raw: V2[], name: string) {
  const pts = raw.filter((p, i) => i === 0 || Math.hypot(p.x - raw[i - 1].x, p.z - raw[i - 1].z) > 0.05);
  const lens = [0];
  for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
  const a = node(pts[0].x, pts[0].z);
  const b = node(pts[pts.length - 1].x, pts[pts.length - 1].z);
  const e: Edge = { id: EDGES.length, a, b, kind, pts, lens, len: lens[lens.length - 1], name };
  EDGES.push(e);
  NODES[a].edges.push(e.id);
  NODES[b].edges.push(e.id);
}

/** Есть ли участок улицы между соседними перекрёстками сетки */
export function hasH(i: number, j: number) {
  if (i === 2 && !CROSSING_ROWS.includes(j)) return false;
  if (i === 5 && j === 4) return false;
  if (j === 5 && (i === 3 || i === 4)) return false; // центральный парк
  if (j === 1 && i === 6) return false; // лесопарк
  if (j === 4 && i === 0) return false; // большой жилой квартал
  return true;
}
export function hasV(i: number, j: number) {
  if (j === 2 && !RIVER_BRIDGES.includes(i)) return false;
  if (i === 4 && (j === 4 || j === 5)) return false;
  if (i === 1 && j === 0) return false;
  return true;
}

// ---------- дворы: въезд с одной улицы, выезд на другую ----------
interface YardDef {
  i: number;
  j: number;
  a: "top" | "bottom" | "left" | "right";
  b: "top" | "bottom" | "left" | "right";
}
export const YARDS: YardDef[] = [
  { i: 0, j: 3, a: "top", b: "right" },
  { i: 0, j: 0, a: "bottom", b: "left" },
  { i: 1, j: 4, a: "left", b: "right" },
  { i: 4, j: 1, a: "top", b: "bottom" },
  { i: 1, j: 1, a: "left", b: "bottom" },
  { i: 6, j: 4, a: "top", b: "left" },
  { i: 3, j: 0, a: "left", b: "bottom" },
];

export const cellRect = (i: number, j: number) => ({ x0: X[i], x1: X[i + 1], z0: Z[j], z1: Z[j + 1] });

function sidePoint(i: number, j: number, s: YardDef["a"]): V2 {
  const r = cellRect(i, j);
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.z0 + r.z1) / 2;
  if (s === "top") return { x: cx, z: r.z0 };
  if (s === "bottom") return { x: cx, z: r.z1 };
  if (s === "left") return { x: r.x0, z: cz };
  return { x: r.x1, z: cz };
}

function rounded(a: V2, c: V2, b: V2): V2[] {
  const k = 7;
  const la = Math.hypot(a.x - c.x, a.z - c.z);
  const lb = Math.hypot(b.x - c.x, b.z - c.z);
  const p = { x: c.x + ((a.x - c.x) / la) * k, z: c.z + ((a.z - c.z) / la) * k };
  const q = { x: c.x + ((b.x - c.x) / lb) * k, z: c.z + ((b.z - c.z) / lb) * k };
  const out = [a];
  for (let s = 0; s <= 6; s++) {
    const t = s / 6;
    const u = 1 - t;
    out.push({ x: u * u * p.x + 2 * u * t * c.x + t * t * q.x, z: u * u * p.z + 2 * u * t * c.z + t * t * q.z });
  }
  out.push(b);
  return out;
}

const yardPts = YARDS.map((y) => {
  const a = sidePoint(y.i, y.j, y.a);
  const b = sidePoint(y.i, y.j, y.b);
  const r = cellRect(y.i, y.j);
  const c = { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 };
  const straight = Math.abs(a.x - b.x) < 1 || Math.abs(a.z - b.z) < 1;
  return straight ? [a, b] : rounded(a, c, b);
});

// ---------- парковые аллеи ----------
function curve(a: V2, c: V2, b: V2, n = 10): V2[] {
  const out: V2[] = [];
  for (let s = 0; s <= n; s++) {
    const t = s / n;
    const u = 1 - t;
    out.push({ x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, z: u * u * a.z + 2 * u * t * c.z + t * t * b.z });
  }
  return out;
}
const R = 17;
const PN = { x: POND.x, z: POND.z - R };
const PS = { x: POND.x, z: POND.z + R };
const PW = { x: POND.x - R, z: POND.z };
const PE = { x: POND.x + R, z: POND.z };
export const FOREST_A = { x: X[6], z: -150 };
export const FOREST_B = { x: X[7], z: -96 };
const parkPts: V2[][] = [
  [{ x: X[4], z: Z[4] }, ...curve({ x: 0, z: 68 }, { x: 14, z: 84 }, PN)],
  [...curve(PS, { x: -14, z: 150 }, { x: 0, z: 164 }), { x: X[4], z: Z[6] }],
  [...curve({ x: X[3], z: Z[5] }, { x: -40, z: 98 }, PW)],
  [...curve(PE, { x: 38, z: 140 }, { x: X[5], z: Z[5] })],
  curve(PN, { x: PE.x, z: PN.z }, PE),
  curve(PE, { x: PE.x, z: PS.z }, PS),
  curve(PS, { x: PW.x, z: PS.z }, PW),
  curve(PW, { x: PW.x, z: PN.z }, PN),
  [FOREST_A, ...curve({ x: 140, z: -150 }, { x: 168, z: -152 }, { x: 160, z: -124 }), ...curve({ x: 160, z: -124 }, { x: 152, z: -96 }, { x: 176, z: -96 }), FOREST_B],
];

// ---------- сборка улиц (с учётом точек примыкания дворов и аллей) ----------
const joints: V2[] = [...yardPts.flatMap((p) => [p[0], p[p.length - 1]]), FOREST_A, FOREST_B];

for (let j = 0; j < Z.length; j++)
  for (let i = 0; i < X.length - 1; i++) {
    if (!hasH(i, j)) continue;
    const cuts = joints.filter((p) => Math.abs(p.z - Z[j]) < 0.5 && p.x > X[i] + 1 && p.x < X[i + 1] - 1).map((p) => p.x);
    const xs = [X[i], ...cuts.sort((a, b) => a - b), X[i + 1]];
    for (let k = 1; k < xs.length; k++) addEdge("street", [{ x: xs[k - 1], z: Z[j] }, { x: xs[k], z: Z[j] }], `ул. ${STREETS_H[j]}`);
  }
for (let i = 0; i < X.length; i++)
  for (let j = 0; j < Z.length - 1; j++) {
    if (!hasV(i, j)) continue;
    const cuts = joints.filter((p) => Math.abs(p.x - X[i]) < 0.5 && p.z > Z[j] + 1 && p.z < Z[j + 1] - 1).map((p) => p.z);
    const zs = [Z[j], ...cuts.sort((a, b) => a - b), Z[j + 1]];
    for (let k = 1; k < zs.length; k++) addEdge("street", [{ x: X[i], z: zs[k - 1] }, { x: X[i], z: zs[k] }], STREETS_V[i]);
  }
const YARD_NAMES = ["Двор на Западной", "Двор «Горка»", "Кленовый двор", "Старый двор", "Двор у реки", "Южный двор", "Тверской двор"];
yardPts.forEach((p, k) => addEdge("yard", p, YARD_NAMES[k]));
parkPts.forEach((p, k) => addEdge("park", p, k === 8 ? "Лесопарк" : "Центральный парк"));

for (const [i, j] of SIGNALS) {
  const n = NODES.find((q) => q.x === X[i] && q.z === Z[j]);
  if (n) n.signal = true;
}

// ---------- загородные дороги ----------
addEdge("road", [{ x: X[7], z: 0 }, { x: 262, z: 0 }], "Загородное шоссе");
addEdge("road", [...curve({ x: 262, z: 0 }, { x: 330, z: 0 }, { x: 350, z: 40 }), ...curve({ x: 350, z: 40 }, { x: 370, z: 80 }, { x: 420, z: 80 })], "Берёзовый тракт");
addEdge("road", [{ x: 420, z: 80 }, { x: 500, z: 80 }, ...curve({ x: 500, z: 80 }, { x: 532, z: 82 }, { x: 540, z: 116 })], "дер. Берёзовка");
addEdge("road", [...curve({ x: 420, z: 80 }, { x: 436, z: 10 }, { x: 486, z: 10 }), { x: 590, z: 10 }], "Аэропортовое шоссе");
addEdge("road", [...curve({ x: 590, z: 10 }, { x: 624, z: 14 }, { x: 618, z: 66 }), ...curve({ x: 618, z: 66 }, { x: 610, z: 122 }, { x: 540, z: 116 })], "Объездная");

// деревни и просёлки: север за рекой и юг за трюк-парком
const road = (name: string, pts: V2[], dirt = false) => {
  addEdge("road", pts, name);
  EDGES[EDGES.length - 1].dirt = dirt;
};
const P = (x: number, z: number) => ({ x, z });
road("Сосновский тракт", [...curve(P(262, 0), P(330, -2), P(330, -18)), ...curve(P(330, -60), P(330, -80), P(330, -96))]);
road("Озёрная дорога", curve(P(330, -96), P(332, -150), P(440, -140), 16));
road("Хуторской просёлок", curve(P(440, -140), P(510, -172), P(560, -110), 16), true);
road("Старая гать", curve(P(330, -96), P(420, -40), P(560, -110), 20), true);
road("Мельничный спуск", [P(560, -110), P(560, -60), P(560, -14), ...curve(P(560, -14), P(560, 10), P(590, 10))], true);
road("Зареченское шоссе", curve(P(540, 116), P(576, 180), P(520, 220), 16));
road("Медовый просёлок", curve(P(520, 220), P(490, 286), P(400, 272), 16), true);
road("Лесная дорога", curve(P(400, 272), P(286, 288), P(270, 220), 16), true);
road("Кордонный тракт", [...curve(P(270, 220), P(268, 150), P(352, 168), 14), ...curve(P(352, 168), P(420, 184), P(420, 130)), P(420, 80)], true);
road("Полевая тропа", curve(P(270, 220), P(340, 250), P(400, 272)), true);

/** лежит ли точка (с запасом) на проезжей части улицы, шоссе, двора или аллеи */
export function onCarriageway(x: number, z: number, pad = 0.6) {
  for (const e of EDGES) {
    const half = (e.kind === "street" || e.kind === "road" ? ROAD_HALF : 2.8) + pad;
    for (let k = 1; k < e.pts.length; k++) {
      const a = e.pts[k - 1];
      const b = e.pts[k];
      if (x < Math.min(a.x, b.x) - half || x > Math.max(a.x, b.x) + half || z < Math.min(a.z, b.z) - half || z > Math.max(a.z, b.z) + half) continue;
      const vx = b.x - a.x;
      const vz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / (vx * vx + vz * vz || 1)));
      if (Math.hypot(x - a.x - vx * t, z - a.z - vz * t) < half) return true;
    }
  }
  return false;
}

/** сетка проезжей части (1 м) — пешеходы на неё не заходят вне переходов */
const GX = -250;
const GZ = -200;
const GW = 910;
const GH = 540;
let roadGrid: Uint8Array | null = null;
export function isRoad(x: number, z: number) {
  if (!roadGrid) {
    roadGrid = new Uint8Array(GW * GH);
    const half = ROAD_HALF + 0.3;
    for (const e of EDGES) {
      if (e.kind !== "street" && e.kind !== "road") continue;
      for (let k = 1; k < e.pts.length; k++) {
        const a = e.pts[k - 1];
        const b = e.pts[k];
        const vx = b.x - a.x;
        const vz = b.z - a.z;
        const l2 = vx * vx + vz * vz || 1;
        for (let i = Math.floor(Math.min(a.x, b.x) - half); i <= Math.max(a.x, b.x) + half; i++)
          for (let j = Math.floor(Math.min(a.z, b.z) - half); j <= Math.max(a.z, b.z) + half; j++) {
            const t = Math.max(0, Math.min(1, ((i + 0.5 - a.x) * vx + (j + 0.5 - a.z) * vz) / l2));
            if (Math.hypot(i + 0.5 - a.x - vx * t, j + 0.5 - a.z - vz * t) < half) roadGrid[(j - GZ) * GW + (i - GX)] = 1;
          }
      }
    }
  }
  const i = Math.floor(x) - GX;
  const j = Math.floor(z) - GZ;
  return i >= 0 && j >= 0 && i < GW && j < GH && roadGrid[j * GW + i] === 1;
}

// ---------- светофоры ----------
export type Light = "g" | "y" | "r";
const CYCLE = 26;
/** alongX — направление движения вдоль оси X. since — сколько секунд горит текущий сигнал */
export function lightState(time: number, nodeId: number, alongX: boolean): { s: Light; since: number } {
  let t = (time + (nodeId % 5) * 5.2) % CYCLE;
  if (!alongX) t = (t + CYCLE / 2) % CYCLE;
  if (t < 9.5) return { s: "g", since: t };
  if (t < 12) return { s: "y", since: t - 9.5 };
  return { s: "r", since: t - 12 };
}

// ---------- зоны кварталов ----------
export type Zone = "suburb" | "oldtown" | "downtown" | "industrial" | "park" | "plaza" | "gas" | "forest" | "river";
export function zoneOf(i: number, j: number): Zone {
  if (j === 2) return "river";
  if ((i === 3 || i === 4) && (j === 4 || j === 5)) return "park";
  if (i === 6 && (j === 0 || j === 1)) return "forest";
  if (i === 3 && j === 3) return "plaza";
  if (i === 4 && j === 3) return "gas";
  if (i === 2) return "industrial";
  if (i <= 1) return "suburb";
  if (i === 6 || (i === 4 && j === 0) || (i === 5 && j >= 3)) return "downtown";
  return "oldtown";
}

export function isWater(x: number, z: number) {
  if (z > RIVER.z0 && z < RIVER.z1) return true;
  if (x > CANAL.x0 && x < CANAL.x1 && z > CANAL.z0) return true;
  return Math.hypot(x - POND.x, z - POND.z) < POND.r;
}
export const onRiverBridge = (x: number) => RIVER_BRIDGES.some((i) => Math.abs(x - X[i]) < WALK);
export const onCanalBridge = (z: number) => CANAL_BRIDGE_ROWS.some((j) => Math.abs(z - Z[j]) < WALK);

/** Точка на участке дороги по пройденному расстоянию */
export function pointOn(e: Edge, s: number): { x: number; z: number; dx: number; dz: number } {
  let k = 1;
  while (k < e.pts.length - 1 && e.lens[k] < s) k++;
  const a = e.pts[k - 1];
  const b = e.pts[k];
  const seg = e.lens[k] - e.lens[k - 1] || 1;
  const t = Math.max(0, Math.min(1, (s - e.lens[k - 1]) / seg));
  return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / seg, dz: (b.z - a.z) / seg };
}

// ---------- проезжая часть: пешеходам здесь не место ----------
function nearestStreet(x: number, z: number) {
  let best = { d: Infinity, x: 0, z: 0, dx: 1, dz: 0 };
  for (const e of EDGES) {
    if (e.kind !== "street") continue;
    const a = e.pts[0];
    const b = e.pts[e.pts.length - 1];
    const px = Math.max(Math.min(a.x, b.x), Math.min(Math.max(a.x, b.x), x));
    const pz = Math.max(Math.min(a.z, b.z), Math.min(Math.max(a.z, b.z), z));
    const d = Math.hypot(x - px, z - pz);
    if (d < best.d) best = { d, x: px, z: pz, dx: (b.x - a.x) / e.len, dz: (b.z - a.z) / e.len };
  }
  return best;
}

export const onRoadway = (x: number, z: number, margin = ROAD_HALF + 0.6) => nearestStreet(x, z).d < margin;

/** Выталкивает точку с проезжей части на ближайший тротуар */
export function pushOffRoad(p: V2, margin = ROAD_HALF + 1) {
  // два прохода — для точек на перекрёстках
  for (let k = 0; k < 3; k++) {
    const s = nearestStreet(p.x, p.z);
    if (s.d >= margin - 0.01) break;
    let nx = p.x - s.x;
    let nz = p.z - s.z;
    if (s.d < 0.05) {
      nx = -s.dz;
      nz = s.dx;
    }
    const l = Math.hypot(nx, nz) || 1;
    p.x = s.x + (nx / l) * margin;
    p.z = s.z + (nz / l) * margin;
  }
  return p;
}
