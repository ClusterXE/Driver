// Крыши: квартал с плоскими крышами, трамплины-катапульты между ними и звёзды наверху.
// Прыжок рассчитывается по точке приземления, поэтому долететь можно всегда.
import * as THREE from "three";
import { GROUND, NO_TEX } from "./assets";
import { rgb, type Builder, type RGB } from "./builder";
import type { World } from "./collision";
import { signBoard } from "./decor";
import { makeItem, waveItem } from "./items";
import { liveRoofs } from "./roofdecor";
import { height, type V2 } from "./map";
import { project, type Spot } from "./nav";

export const ROOF_Y = 9;
/** светящиеся в темноте окна */
const LIT = NO_TEX + 64;

type Rect = { x0: number; x1: number; z0: number; z1: number };
/** всё, по чему можно ехать над землёй: крыша, мост, помост или наклонный подъём */
export interface Deck extends Rect {
  name: string;
  /** высота у края x0/z0 и у края x1/z1 */
  h0: number;
  h1: number;
  axis: "x" | "z";
  /** отступ от краёв вдоль и поперёк */
  along: number;
  across: number;
}
export interface Roof extends Deck {
  id: "A" | "B" | "C" | "D" | "E";
}

const flat = (id: Roof["id"], name: string, x0: number, x1: number, z0: number, z1: number): Roof => ({ id, name, x0, x1, z0, z1, h0: ROOF_Y, h1: ROOF_Y, axis: "x", along: 1.7, across: 1.7 });
const plank = (name: string, x0: number, x1: number, z0: number, z1: number, axis: "x" | "z", h0 = ROOF_Y, h1 = h0): Deck => ({ name, x0, x1, z0, z1, h0, h1, axis, along: 0, across: 1.1 });

/** дощатые мосты, подъём с улицы и помост на крыше */
export const PLANKS: Deck[] = [
  plank("Мост «Вертодром — Сад»", 44, 68, -162.5, -157.5, "x"),
  plank("Мост «Сад — Бассейн»", 108.5, 113.5, -136.5, -111.5, "z"),
  plank("Мост «Лофт — Вертодром»", -11, 12, -157.5, -152, "x"),
  plank("Мост с подъёма", 43, 68, -110.5, -105.5, "x"),
  plank("Площадка подъёма", 39.5, 46, -112, -103, "z"),
  plank("Деревянный подъём", 39.5, 46, -104, -77, "z", ROOF_Y, 0),
  plank("Въезд на помост", -44, -38.5, -92, -79, "z", ROOF_Y + 3.2, ROOF_Y),
  plank("Помост с антеннами", -46, -27, -99, -91, "x", ROOF_Y + 3.2),
];
const heightOn = (d: Deck, x: number, z: number) => {
  const t = d.axis === "x" ? (x - d.x0) / (d.x1 - d.x0) : (z - d.z0) / (d.z1 - d.z0);
  return d.h0 + (d.h1 - d.h0) * Math.max(0, Math.min(1, t));
};
const bounds = (d: Deck): Rect => {
  const mx = d.axis === "x" ? d.along : d.across;
  const mz = d.axis === "z" ? d.along : d.across;
  return { x0: d.x0 + mx, x1: d.x1 - mx, z0: d.z0 + mz, z1: d.z1 - mz };
};
const inside = (d: Deck, x: number, z: number) => {
  const r = bounds(d);
  return x >= r.x0 && x <= r.x1 && z >= r.z0 && z <= r.z1;
};
const LIFT = { x: -16.5, z: -136.5, top: -146 };

export const ROOFS: Roof[] = [
  flat("A", "Крыша «Вертодром»", 9, 47, -171, -133),
  flat("B", "Крыша «Сад»", 65, 119, -171, -133),
  flat("C", "Крыша «Бассейн»", 65, 119, -115, -77),
  flat("D", "Крыша «Антенны»", -55, -9, -115, -77),
  flat("E", "Крыша «Лофт»", -25, -8.5, -171, -141),
];

/** кварталы сетки, занятые крышами — обычная застройка их пропускает */
export const isRoofCell = (i: number, j: number) => (i === 4 && j === 0) || (i === 5 && (j === 0 || j === 1)) || (i === 3 && j === 1);
/** двор с главным трамплином */
export const LAUNCH_LOT = { x0: 8.6, x1: 24.6, z0: -115.4, z1: -76.6 };

interface Pad {
  kind?: "trampoline" | "zip";
  from: Roof["id"] | null;
  x: number;
  z: number;
  to: V2;
  roof: Roof["id"] | null;
}

const PADS: Pad[] = [
  { from: null, x: 17, z: -86, to: { x: 22, z: -146 }, roof: "A" },
  { from: "A", x: 43, z: -152, to: { x: 72, z: -152 }, roof: "B" },
  { from: "B", x: 104, z: -137, to: { x: 104, z: -103 }, roof: "C" },
  { from: "C", x: 69, z: -96, to: { x: -18, z: -90 }, roof: "D" },
  { from: "D", x: -14, z: -110, to: { x: 20, z: -158 }, roof: "A" },
  { kind: "trampoline", from: "C", x: 77, z: -111, to: { x: 76, z: -146 }, roof: "B" },
  { kind: "zip", from: "E", x: -20, z: -165, to: { x: -21, z: -99 }, roof: "D" },
  // спуски на улицу
  { from: "B", x: 114, z: -166, to: { x: 92, z: -180 }, roof: null },
  { from: "D", x: -50, z: -81, to: { x: -36, z: -68 }, roof: null },
];

export const ROOF_SPOT: Spot = (() => {
  const pr = project({ x: 17, z: -68 });
  return { x: 17, z: -68, edge: pr.edge, s: pr.s, side: 1, name: "Трамплин на крыши" };
})();

/** препятствия на крышах: круги [x, z, r] */
const BLOCKS: Record<Roof["id"], [number, number, number][]> = { A: [], B: [], C: [], D: [], E: [] };

export function buildRoofBlocks(
  b: Builder,
  world: World,
  footprints: { x0: number; x1: number; z0: number; z1: number; tone: number }[],
) {
  const walls: Record<Roof["id"], number> = { A: 0x8d5f4c, B: 0x52667f, C: 0xc9b79c, D: 0x5d5873, E: 0x3f6f68 };
  const floors: Record<Roof["id"], number> = { A: 0x6b7280, B: 0x7c8a6a, C: 0xbfa98a, D: 0x565b68, E: 0x8a7560 };
  const Y = ROOF_Y;
  const block = (id: Roof["id"], x: number, z: number, r: number) => BLOCKS[id].push([x, z, r]);

  for (const r of ROOFS) {
    const w = r.x1 - r.x0;
    const d = r.z1 - r.z0;
    const cx = (r.x0 + r.x1) / 2;
    const cz = (r.z0 + r.z1) / 2;
    b.box(cx, 0, cz, w, Y - 0.12, d, rgb(walls[r.id]));
    b.flat(r.x0 + 0.4, r.x1 - 0.4, r.z0 + 0.4, r.z1 - 0.4, Y - 0.08, rgb(floors[r.id]).map((v) => v * 1.9) as RGB, GROUND.concrete);
    // окна на фасадах, которые видит камера
    for (let floor = 0; floor < 3; floor++) {
      const y = 1.2 + floor * 2.7;
      for (let x = r.x0 + 1.8; x < r.x1 - 1; x += 3.1) b.box(x, y, r.z1 + 0.03, 1.6, 1.5, 0.1, rgb((x + floor) % 5 < 2 ? 0xffe3a1 : 0x9ec9e8), (x + floor) % 5 < 2 ? LIT : NO_TEX);
      for (let z = r.z0 + 1.8; z < r.z1 - 1; z += 3.1) b.box(r.x1 + 0.03, y, z, 0.1, 1.5, 1.6, rgb(Math.abs(z + floor) % 5 < 2 ? 0xffe3a1 : 0x9ec9e8), Math.abs(z + floor) % 5 < 2 ? LIT : NO_TEX);
    }
    // первый этаж: витрины с полосатыми козырьками
    for (let x = r.x0 + 3; x < r.x1 - 3; x += 7)
      for (let k = 0; k < 5; k++) b.box(x - 1.6 + k * 0.8, 2.5, r.z1 + 0.6, 0.8, 0.14, 1.2, rgb(k % 2 ? 0xf8fafc : 0xdc2626));
    // парапет
    const rim = rgb(0xe5e1d8);
    const open = (x: number, z: number) => PLANKS.some((p) => p.h0 === ROOF_Y && x > p.x0 - 0.3 && x < p.x1 + 0.3 && z > p.z0 - 0.3 && z < p.z1 + 0.3);
    for (let x = r.x0 + 0.75; x < r.x1; x += 1.5) for (const z of [r.z0 + 0.2, r.z1 - 0.2]) if (!open(x, z)) b.box(x, Y - 0.12, z, 1.52, 0.55, 0.4, rim);
    for (let z = r.z0 + 0.75; z < r.z1; z += 1.5) for (const x of [r.x0 + 0.2, r.x1 - 0.2]) if (!open(x, z)) b.box(x, Y - 0.12, z, 0.4, 0.55, 1.52, rim);
    world.box(r.x0, r.x1, r.z0, r.z1);
    footprints.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, tone: 1 });
  }

  // дощатые мосты и подъёмы
  for (const p of PLANKS) {
    const alongX = p.axis === "x";
    const len = alongX ? p.x1 - p.x0 : p.z1 - p.z0;
    const wid = alongX ? p.z1 - p.z0 : p.x1 - p.x0;
    const n = Math.ceil(len / 0.9);
    for (let k = 0; k < n; k++) {
      const u = (k + 0.5) / n;
      const x = alongX ? p.x0 + len * u : (p.x0 + p.x1) / 2;
      const z = alongX ? (p.z0 + p.z1) / 2 : p.z0 + len * u;
      const y = heightOn(p, x, z) - 0.3;
      b.box(x, y, z, alongX ? (len / n) * 0.9 : wid, 0.24, alongX ? wid : (len / n) * 0.9, rgb(k % 3 === 0 ? 0xb7813f : k % 3 === 1 ? 0xa06a32 : 0xc58f4c), GROUND.wood);
      // перила и опоры
      if (k % 3 === 1)
        for (const s of [-1, 1]) {
          const px = x + (alongX ? 0 : (s * wid) / 2);
          const pz = z + (alongX ? (s * wid) / 2 : 0);
          b.box(px, y + 0.2, pz, 0.2, 1, 0.2, rgb(0x6d4a28), GROUND.wood);
          b.box(px, y + 1.1, pz, alongX ? 2.7 : 0.14, 0.12, alongX ? 0.14 : 2.7, rgb(0x6d4a28), GROUND.wood);
          const overStreet = Math.abs(x - 56) < 6;
          if (y > 1.5 && k % 6 === 1 && !overStreet && !(p.name.includes("Сад — Бассейн") && Math.abs(z + 124) < 6) && !(p.name.includes("Лофт") && Math.abs(x) < 6)) {
            b.box(px, 0, pz, 0.35, y, 0.35, rgb(0x7a5330), GROUND.wood);
            world.circle(px, pz, 0.3);
          }
        }
    }
  }
  // борта деревянного подъёма: снизу в него не въехать сбоку
  for (const x of [39.5, 46]) world.box(x - 0.2, x + 0.2, -103, -80);
  world.box(39.5, 46, -103.4, -102.6);
  footprints.push({ x0: 39.5, x1: 46, z0: -112, z1: -77, tone: 0 });
  b.flat(38.5, 47, -77, -74.5, 0.19, rgb(0xfacc15));
  // лофт: сушилка, гамак, мангал, кирпичная надстройка
  for (let k = 0; k < 6; k++) b.box(-23, Y + 1.5, -168 + k * 0.7, 0.05, 0.6, 0.45, rgb([0xf43f5e, 0x38bdf8, 0xf8fafc][k % 3]));
  b.box(-11.5, Y - 0.1, -167, 3, 2.4, 3.4, rgb(0x9a4b36), GROUND.wood);
  b.box(-11.5, Y + 2.3, -167, 3.4, 0.25, 3.8, rgb(0x334155));
  BLOCKS.E.push([-11.5, -167, 2]);
  // шахта подъёмника
  for (const dx of [-3.6, 3.6]) for (const dz of [-3.4, 3.4]) b.box(LIFT.x + dx, 0, LIFT.z + dz, 0.3, Y + 3.4, 0.3, rgb(0xf59e0b));
  for (const dz of [-3.4, 3.4]) b.box(LIFT.x, Y + 3.2, LIFT.z + dz, 7.5, 0.3, 0.3, rgb(0xf59e0b));
  footprints.push({ x0: -20, x1: -13, z0: -140, z1: -133, tone: 2 });

  // напольные композиции: плоские, по ним можно ездить
  const paint = (x: number, z: number, sx: number, sz: number, c: number, lift = 0) => b.box(x, Y - 0.09 + lift, z, sx, 0.04, sz, rgb(c));
  // A «Вертодром»: бетонные квадраты, жёлто-чёрная кромка и разметка руления
  for (let i = 0; i < 30; i++) for (const z of [-169.6, -134.6]) paint(10.6 + i * 1.2, z, 1.2, 0.8, i % 2 ? 0x1f2937 : 0xfacc15, 0.01);
  for (let i = 0; i < 9; i++) paint(26, -156 + i * 2.4, 0.5, 1.4, 0xfacc15);
  paint(39, -144, 11, 11, 0x3f4754);
  paint(39, -144, 8.5, 8.5, 0x6b7280, 0.01);
  paint(39, -144, 1.2, 6, 0xf8fafc, 0.02);
  paint(39, -144, 6, 1.2, 0xf8fafc, 0.02);
  // B «Сад»: газоны, каменные дорожки и клумбы
  for (const [x, z] of [[77, -159], [99, -159], [77, -145], [106, -145]]) {
    paint(x, z, 15, 9, 0x4d8b3a);
    for (let i = 0; i < 26; i++) paint(x - 6.8 + ((i * 5.3) % 13.6), z - 3.8 + ((i * 2.9) % 7.6), 0.45, 0.45, [0xf472b6, 0xfacc15, 0xf8fafc, 0xa855f7][i % 4], 0.02);
  }
  for (let i = 0; i < 40; i++) paint(68 + i * 1.25, -152 + Math.sin(i * 0.5) * 1.3, 0.95, 1.8, i % 2 ? 0xcfc6b0 : 0xb8ae97, 0.02);
  for (let i = 0; i < 24; i++) paint(90 + Math.sin(i * 0.4), -168 + i * 1.45, 1.6, 1, i % 2 ? 0xcfc6b0 : 0xb8ae97, 0.025);
  // C «Бассейн»: дощатый настил, шахматный танцпол и пляж с мячами
  for (let i = 0; i < 26; i++) paint(90, -113.4 + i * 0.46, 19, 0.4, i % 3 ? 0xb7813f : 0x9a6b3a);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) paint(68.5 + i * 1.4, -92 + j * 1.4, 1.4, 1.4, (i + j) % 2 ? 0x111827 : 0xf1f5f9);
  paint(106, -88, 16, 13, 0xe8cf94);
  for (let i = 0; i < 14; i++) paint(99 + ((i * 3.7) % 14), -93.5 + ((i * 2.3) % 11), 0.8, 0.8, [0xef4444, 0x0ea5e9, 0xf8fafc][i % 3], 0.02);
  // D «Антенны»: дорожки микросхемы и большое граффити
  paint(-32, -96, 42, 0.35, 0x22d3ee);
  for (let i = 0; i < 9; i++) {
    const x = -51 + i * 4.8;
    paint(x, -96 + (i % 2 ? 4 : -4), 0.35, 8, 0x22d3ee);
    paint(x, -96 + (i % 2 ? 8 : -8), 1.2, 1.2, i % 3 ? 0xfacc15 : 0xf43f5e, 0.02);
  }
  for (let k = 0; k < 60; k++) paint(-22 + Math.cos(k * 0.21) * (k * 0.11), -101 + Math.sin(k * 0.21) * (k * 0.11), 0.9, 0.9, [0xf43f5e, 0xfacc15, 0xa78bfa, 0x4ade80][Math.floor(k / 15)], 0.02 + k * 0.0002);
  // E «Лофт»: паркет, красная дорожка и шахматная доска
  for (let i = 0; i < 24; i++) paint(-17, -169.4 + i * 1.18, 13.5, 1.1, i % 2 ? 0xa9713d : 0x8b5a2b);
  paint(-17, -154, 4, 22, 0x991b1b, 0.02);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) paint(-20 + i * 1.2, -150 + j * 1.2, 1.2, 1.2, (i + j) % 2 ? 0x14161a : 0xf1ede2, 0.04);

  const vent = (id: Roof["id"], x: number, z: number) => {
    b.box(x, Y - 0.1, z, 2, 1.1, 1.6, rgb(0xcbd5e1));
    b.box(x, Y + 1, z, 1.3, 0.15, 1, rgb(0x475569));
    block(id, x, z, 1.2);
  };
  const tank = (id: Roof["id"], x: number, z: number, c: number) => {
    for (const dx of [-0.8, 0.8]) for (const dz of [-0.8, 0.8]) b.box(x + dx, Y - 0.1, z + dz, 0.18, 1.6, 0.18, rgb(0x334155));
    b.box(x, Y + 1.4, z, 2.4, 2.2, 2.4, rgb(c), GROUND.wood);
    b.cone(x, Y + 3.6, z, 1.9, 1.1, 8, rgb(0x7f1d1d));
    block(id, x, z, 1.5);
  };
  const line = (x: number, z: number, sx: number, sz: number, c: RGB) => b.box(x, Y - 0.08, z, sx, 0.04, sz, c);

  // A — вертолётная площадка и вертолёт
  {
    const white = rgb(0xf8fafc);
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      b.box(26 + Math.cos(a) * 7, Y - 0.08, -164 + Math.sin(a) * 5.6, 1.2, 0.05, 0.5, white, NO_TEX, -a + Math.PI / 2);
    }
    line(24.4, -164, 0.6, 5, white);
    line(27.6, -164, 0.6, 5, white);
    line(26, -164, 3.2, 0.6, white);
    vent("A", 12.5, -137);
    vent("A", 16, -137);
    tank("A", 43, -167, 0x8b5e3c);
    // вертолёт в углу
    b.box(13, Y + 0.6, -167, 2.2, 1.5, 3, rgb(0xef4444));
    b.box(13, Y + 1, -163.9, 0.45, 0.45, 3.4, rgb(0xef4444));
    b.box(13, Y + 2.3, -167, 0.25, 0.12, 7.4, rgb(0x111827));
    b.box(13, Y + 2.3, -167, 7.4, 0.12, 0.25, rgb(0x111827));
    block("A", 13, -167, 2.4);
  }
  // B — сад на крыше
  {
    for (const [x, z] of [[78, -167], [86, -167], [94, -167], [78, -137], [86, -137]]) {
      b.box(x, Y - 0.1, z, 5.4, 0.6, 2.2, rgb(0x7c4a2d), GROUND.wood);
      for (let k = -2; k <= 2; k++) {
        b.box(x + k, Y + 0.5, z, 0.7, 0.55, 0.9, rgb([0x22c55e, 0xf472b6, 0x16a34a, 0xfacc15, 0x4ade80][k + 2]));
      }
      block("B", x - 1.4, z, 1.4);
      block("B", x + 1.4, z, 1.4);
    }
    for (const [x, z] of [[68, -167], [68, -137], [117, -150]]) {
      b.box(x, Y - 0.1, z, 0.35, 1.8, 0.35, rgb(0x6d4729));
      b.cone(x, Y + 1.2, z, 1.6, 2.4, 7, rgb(0x2f9e44), rgb(0x37b24d));
      block("B", x, z, 0.8);
    }
    // беседка
    for (const dx of [-2.2, 2.2]) for (const dz of [-1.8, 1.8]) b.box(95 + dx, Y - 0.1, -138 + dz, 0.25, 2.6, 0.25, rgb(0xf8fafc));
    b.cone(95, Y + 2.5, -138, 3.8, 1.5, 4, rgb(0x0ea5e9), rgb(0xf8fafc));
    block("B", 95, -138, 2.6);
  }
  // C — вечеринка у бассейна
  {
    b.box(90, Y - 0.1, -108, 13, 0.35, 8, rgb(0xf1f5f9));
    b.box(90, Y + 0.26, -108, 11.6, 0.04, 6.6, rgb(0x22c1e8));
    for (const x of [-4.5, -1.5, 1.5, 4.5]) block("C", 90 + x, -108, 3.3);
    for (const [x, z, c] of [[80, -81, 0xf97316], [86, -81, 0x22c55e], [92, -81, 0xec4899], [98, -81, 0x8b5cf6]]) {
      b.box(x, Y - 0.1, z, 1, 0.5, 2.4, rgb(c));
      b.box(x + 1.6, Y - 0.1, z, 0.15, 2.2, 0.15, rgb(0x94a3b8));
      b.cone(x + 1.6, Y + 1.9, z, 1.5, 0.7, 8, rgb(c), rgb(0xffffff));
      block("C", x + 0.6, z, 1.5);
    }
    // бар и гирлянды
    b.box(114, Y - 0.1, -108, 2, 1.3, 7, rgb(0x92400e), GROUND.wood);
    block("C", 114, -110.5, 1.6);
    block("C", 114, -106, 1.6);
    for (let k = 0; k < 16; k++) b.box(68 + k * 3.1, Y + 2.6 + Math.sin(k) * 0.3, -114, 0.35, 0.35, 0.35, rgb([0xfde047, 0xfb7185, 0x67e8f9][k % 3]), LIT);
    for (const x of [68, 114]) b.box(x, Y - 0.1, -114, 0.2, 2.9, 0.2, rgb(0x334155));
  }
  // D — антенны, солнечные панели, граффити
  {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++) {
        const x = -48 + i * 5;
        const z = -110 + j * 4.4;
        b.box(x, Y - 0.1, z, 0.2, 0.7, 0.2, rgb(0x94a3b8));
        b.box(x, Y + 0.6, z, 3.8, 0.14, 2.6, rgb(0x1e3a8a));
        block("D", x, z, 1.9);
      }
    b.box(-30, Y - 0.1, -112.5, 0.35, 8, 0.35, rgb(0xdc2626));
    for (let k = 0; k < 4; k++) b.box(-30, Y + 1.6 + k * 1.8, -112.5, 2.4 - k * 0.45, 0.12, 0.12, rgb(0xf8fafc));
    b.box(-30, Y + 7.9, -112.5, 0.45, 0.45, 0.45, rgb(0xff3b3b), LIT);
    block("D", -30, -112.5, 0.8);
    tank("D", -12, -80, 0x64748b);
    vent("D", -22, -80);
    ([0xf43f5e, 0xfacc15, 0x22d3ee, 0xa78bfa] as const).forEach((c, i) => line(-38 + i * 4.5, -86, 3.4, 3.4, rgb(c)));
  }
}

interface Flight {
  mode: "jump" | "trampoline" | "zip" | "lift";
  t: number;
  T: number;
  from: V2 & { y: number };
  to: V2 & { y: number };
  peak: number;
  roof: Roof | null;
}
interface Star {
  m: THREE.Group;
  x: number;
  y: number;
  z: number;
  wait: number;
}

const STARS: [number, number, number?][] = [
  [20, -150], [30, -143], [36, -158], [20, -164], [32, -136],
  [76, -152], [88, -147], [100, -160], [108, -150], [88, -159],
  [75, -90], [88, -96], [100, -88], [105, -112], [74, -110],
  [-44, -95, ROOF_Y + 3.2], [-33, -95, ROOF_Y + 3.2], [-24, -92], [-20, -104], [-42, -81],
  [56, -160], [111, -124], [0, -154.5], [56, -108], [-17, -156], [42.7, -90, 4.4],
];

export class Rooftops {
  /** поверхность над землёй, по которой сейчас едет машина */
  roof: Deck | null = null;
  flight: Flight | null = null;
  /** всего собрано за запуск — для челленджа */
  collected = 0;
  private group = new THREE.Group();
  private stars: Star[] = [];
  private pads: THREE.Group[] = [];
  private cabin = new THREE.Group();
  private life = liveRoofs(ROOF_Y);
  private pos = { x: 0, z: 0, h: 0 };
  private cooldown = 0;
  private liftArmed = true;
  private t = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.group.add(this.life.group);
    const arrowGeo = new THREE.ConeGeometry(0.8, 1.8, 4).rotateX(Math.PI / 2);
    const part = (g: THREE.Object3D, c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshLambertMaterial({ color: c }));
      m.position.set(x, y, z);
      m.castShadow = true;
      g.add(m);
      return m;
    };
    for (const p of PADS) {
      const g = new THREE.Group();
      const color = p.kind === "trampoline" ? 0xf472b6 : p.kind === "zip" ? 0xa78bfa : p.roof ? 0x22d3ee : 0xf43f5e;
      const base = new THREE.Group();
      part(base, 0x1f2937, 0, 0, 0, 5.4, 0.35, 5.4);
      if (p.kind === "trampoline") {
        part(base, 0x111827, 0, 0.55, 0, 4.4, 0.18, 4.4);
        for (const x of [-2.3, 2.3]) for (let k = -2; k <= 2; k += 1) part(base, 0x94a3b8, x, 0.35, k, 0.2, 0.55, 0.2);
      }
      const frame = new THREE.Group();
      for (const s of [-1, 1]) {
        part(frame, color, 0, 0.3, s * 2.5, 5.2, 0.2, 0.3);
        part(frame, color, s * 2.5, 0.3, 0, 0.3, 0.2, 5.2);
      }
      const arrows = new THREE.Group();
      for (let k = -1; k <= 1; k++) {
        const a = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
        a.position.set(0, 0.9, k * 1.5);
        a.scale.y = 0.3;
        arrows.add(a);
      }
      arrows.rotation.y = Math.atan2(p.to.x - p.x, p.to.z - p.z);
      g.add(base, frame, arrows);
      g.position.set(p.x, (p.from ? ROOF_Y : height(p.x, p.z)) + 0.15, p.z);
      this.group.add(g);
      this.pads.push(g);
      if (p.kind === "zip") {
        // канат с провисом и две мачты
        for (const e of [p, p.to]) part(this.group, 0x6b7280, e.x + 3, ROOF_Y + 3.5, e.z, 0.35, 7, 0.35);
        const pts = Array.from({ length: 24 }, (_, i) => {
          const u = i / 23;
          return new THREE.Vector3(p.x + 3 + (p.to.x - p.x) * u, ROOF_Y + 6.8 - Math.sin(u * Math.PI) * 1.6, p.z + (p.to.z - p.z) * u);
        });
        const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.09, 5), new THREE.MeshBasicMaterial({ color: 0x1f2937 }));
        this.group.add(cable);
      }
    }
    // кабина подъёмника
    part(this.cabin, 0x334155, 0, 0, 0, 6.6, 0.4, 6.2);
    for (const s of [-1, 1]) part(this.cabin, 0xfacc15, s * 3.2, 0.7, 0, 0.2, 1.1, 6.2);
    this.cabin.position.set(LIFT.x, 0.1, LIFT.z);
    this.group.add(this.cabin);
    for (const [text, x, z, ry] of [["НА КРЫШИ ↑", 11.5, -92, 1], ["ПОДЪЁМ", 49, -76, 1], ["ПОДЪЁМНИК", -24, -133, 1]] as const) {
      const sign = signBoard(text, "#0e7490", "", 5);
      sign.position.set(x, 0.1, z);
      sign.rotation.y = (ry * Math.PI) / 4;
      this.group.add(sign);
    }

    for (const [x, z, y = ROOF_Y] of STARS) {
      const m = makeItem("star", 0.85);
      m.position.set(x, y, z);
      this.group.add(m);
      this.stars.push({ m, x, y, z, wait: 0 });
    }
  }

  /** высота, на которой сейчас машина, или null — если она на земле */
  get y(): number | null {
    const f = this.flight;
    if (f) {
      const s = f.t / f.T;
      if (f.mode === "lift") {
        const u = Math.min(1, s / 0.75);
        return f.from.y + (f.to.y - f.from.y) * u * u * (3 - 2 * u);
      }
      if (f.mode === "zip") return ROOF_Y + 0.4 + Math.sin(Math.min(1, s) * Math.PI) * 1.2;
      return f.from.y + (f.to.y - f.from.y) * s + f.peak * 4 * s * (1 - s);
    }
    return this.roof ? heightOn(this.roof, this.pos.x, this.pos.z) : null;
  }

  get slope() {
    const f = this.flight;
    if (f) {
      if (f.mode === "lift") return 0;
      if (f.mode === "zip") return 0.05;
      return Math.atan2(f.to.y - f.from.y + f.peak * 4 * (1 - 2 * (f.t / f.T)), Math.hypot(f.to.x - f.from.x, f.to.z - f.from.z) || 1) * 0.7;
    }
    const d = this.roof;
    if (!d || d.h0 === d.h1) return 0;
    const len = d.axis === "x" ? d.x1 - d.x0 : d.z1 - d.z0;
    const fwd = d.axis === "x" ? Math.sin(this.pos.h) : Math.cos(this.pos.h);
    return Math.atan2((d.h1 - d.h0) * fwd, len);
  }

  reset() {
    this.roof = null;
    this.flight = null;
    this.cooldown = 0;
  }

  private start(mode: Flight["mode"], from: V2 & { y: number }, to: V2 & { y: number }, T: number, roof: Roof | null, peak = 0) {
    this.flight = { mode, t: 0, T, from, to, peak, roof };
    this.roof = null;
  }

  /** въезд на подъём, подъёмник и трамплины; true в момент старта прыжка */
  tryLaunch(x: number, z: number, speed: number) {
    if (this.flight) return false;
    this.pos.x = x;
    this.pos.z = z;
    // деревянный подъём начинается прямо на тротуаре
    if (!this.roof) {
      const ramp = PLANKS.find((p) => Math.min(p.h0, p.h1) === 0 && inside(p, x, z) && heightOn(p, x, z) < 1);
      if (ramp) this.roof = ramp;
    }
    const inLift = Math.abs(x - LIFT.x) < 3 && Math.abs(z - (this.roof ? LIFT.top : LIFT.z)) < 3;
    if (!inLift) this.liftArmed = true;
    else if (this.liftArmed && this.cooldown <= 0) {
      const up = !this.roof;
      if (up || (this.roof as Roof).id === "E") {
        this.liftArmed = false;
        if (up) this.start("lift", { x: LIFT.x, z: LIFT.z, y: 0 }, { x: LIFT.x, z: LIFT.top, y: ROOF_Y }, 3, ROOFS[4]);
        else this.start("lift", { x: LIFT.x, z: LIFT.top, y: ROOF_Y }, { x: LIFT.x, z: LIFT.z + 6, y: 0 }, 3, null);
        return true;
      }
    }
    if (this.cooldown > 0 || Math.abs(speed) < 2.5) return false;
    const id = (this.roof as Roof | null)?.id ?? null;
    if (this.roof && !id) return false;
    const pad = PADS.find((p) => p.from === id && Math.hypot(p.x - x, p.z - z) < 3.4);
    if (!pad) return false;
    const d = Math.hypot(pad.to.x - x, pad.to.z - z);
    const roof = ROOFS.find((r) => r.id === pad.roof) ?? null;
    const mode = pad.kind ?? "jump";
    const T = mode === "zip" ? 3.4 : mode === "trampoline" ? 2.4 : Math.max(1.3, Math.min(3, d / 38));
    this.start(mode, { x, z, y: id ? ROOF_Y : height(x, z) }, { ...pad.to, y: roof ? ROOF_Y : height(pad.to.x, pad.to.z) }, T, roof, mode === "trampoline" ? 17 : mode === "zip" ? 0 : 6 + d * 0.07);
    return true;
  }

  /** полёт по дуге; возвращает крышу (или "street") в момент приземления */
  fly(dt: number, pl: { x: number; z: number; h: number; vx: number; vz: number; speed: number }): Roof | "street" | null {
    const f = this.flight!;
    f.t = Math.min(f.T, f.t + dt);
    const s = f.t / f.T;
    const dx = f.to.x - f.from.x;
    const dz = f.to.z - f.from.z;
    // подъёмник сначала поднимает, потом машина выкатывается
    const u = f.mode === "lift" ? Math.max(0, (s - 0.75) / 0.25) : f.mode === "zip" ? s * s * (3 - 2 * s) : s;
    pl.x = f.from.x + dx * u;
    pl.z = f.from.z + dz * u;
    if (f.mode !== "lift") pl.h = Math.atan2(dx, dz);
    else pl.h = dz < 0 ? Math.PI : 0;
    pl.speed = 8;
    pl.vx = Math.sin(pl.h) * 8;
    pl.vz = Math.cos(pl.h) * 8;
    this.cabin.position.y = f.mode === "lift" ? (this.y ?? 0) - 0.2 : 0.1;
    if (s < 1) return null;
    this.roof = f.roof;
    this.flight = null;
    this.cooldown = 1.2;
    this.pos.x = pl.x;
    this.pos.z = pl.z;
    this.cabin.position.y = 0.1;
    // на улице выравниваемся вдоль дороги
    if (!this.roof) {
      pl.h = Math.PI / 2;
      pl.vx = 6;
      pl.vz = 0;
    }
    return (this.roof as Roof | null) ?? "street";
  }

  /** края, переходы между поверхностями и надстройки; возвращает скорость удара */
  clamp(pl: { x: number; z: number; h: number; vx: number; vz: number }) {
    let r = this.roof;
    if (!r) return 0;
    let hit = 0;
    const cur = heightOn(r, this.pos.x, this.pos.z);
    let best: Deck | null = null;
    for (const d of [...ROOFS, ...PLANKS] as Deck[]) {
      if (!inside(d, pl.x, pl.z)) continue;
      const h = heightOn(d, pl.x, pl.z);
      if (Math.abs(h - cur) < 0.9 && (!best || h > heightOn(best, pl.x, pl.z))) best = d;
    }
    if (best) this.roof = r = best;
    else if (cur < 1 && pl.z > r.z1 - 0.5 && Math.min(r.h0, r.h1) === 0) {
      // съехали с подъёма на тротуар
      this.roof = null;
      this.pos.h = pl.h;
      return 0;
    } else {
      const b = bounds(r);
      if (pl.x < b.x0 || pl.x > b.x1) {
        pl.x = Math.max(b.x0, Math.min(b.x1, pl.x));
        hit = Math.abs(pl.vx);
        pl.vx *= -0.3;
      }
      if (pl.z < b.z0 || pl.z > b.z1) {
        pl.z = Math.max(b.z0, Math.min(b.z1, pl.z));
        hit = Math.max(hit, Math.abs(pl.vz));
        pl.vz *= -0.3;
      }
    }
    for (const [x, z, rad] of BLOCKS[(r as Roof).id] ?? []) {
      const d = Math.hypot(pl.x - x, pl.z - z);
      const min = rad + 1.1;
      if (d >= min || d < 0.01) continue;
      const nx = (pl.x - x) / d;
      const nz = (pl.z - z) / d;
      pl.x = x + nx * min;
      pl.z = z + nz * min;
      const vn = pl.vx * nx + pl.vz * nz;
      if (vn < 0) {
        hit = Math.max(hit, -vn);
        pl.vx -= nx * vn * 1.3;
        pl.vz -= nz * vn * 1.3;
      }
    }
    this.pos = { x: pl.x, z: pl.z, h: pl.h };
    return hit;
  }

  /** анимация и сбор звёзд; возвращает число подобранных */
  update(dt: number, x: number, z: number) {
    this.life.update(this.t);
    this.t += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.pads.forEach((p, i) => {
      p.children[1].position.y = Math.max(0, Math.sin(this.t * 4 + i)) * 0.18;
      p.children[2].children.forEach((a, k) => (a.position.y = 0.8 + Math.max(0, Math.sin(this.t * 6 - k)) * 0.5));
    });
    let got = 0;
    const y = this.y ?? 0;
    for (const s of this.stars) {
      waveItem(s.m, this.t, s.x + s.z, 1.5);
      if (s.wait > 0) {
        s.wait -= dt;
        s.m.visible = s.wait <= 0;
        continue;
      }
      if (this.roof && Math.abs(y - s.y) < 2 && Math.hypot(s.x - x, s.z - z) < 2.8) {
        s.wait = 90;
        s.m.visible = false;
        got++;
        this.collected++;
      }
    }
    return got;
  }

  /** вернуть все звёзды на место (старт челленджа) */
  refill() {
    for (const s of this.stars) {
      s.wait = 0;
      s.m.visible = true;
    }
  }
}
