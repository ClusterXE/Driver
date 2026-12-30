// Уплотнение кварталов: процедурные здания разных типов и мелочи на тротуарах.
import { GROUND, NO_TEX } from "./assets";
import { rgb, type Builder, type RGB } from "./builder";
import type { World } from "./collision";
import { CANAL, EDGES, RAIL_X, RIVER, pointOn, type Zone } from "./map";

const LIT = NO_TEX + 64;
type Rect = { x0: number; x1: number; z0: number; z1: number };

export interface DenseCtx {
  b: Builder;
  world: World;
  rand: () => number;
  ground: (x: number, z: number) => number;
  free: (f: Rect, pad?: number) => boolean;
  footprints: (Rect & { tone: number })[];
  prop: (name: string, x: number, z: number, rot?: number, r?: number, scale?: number) => boolean;
  tree: (x: number, z: number) => void;
}

type Kind = "tower" | "brick" | "town" | "shop" | "chapel" | "parking" | "kiosk" | "green" | "deco";

const MIX: Partial<Record<Zone, Kind[]>> = {
  downtown: ["tower", "tower", "deco", "brick", "shop", "parking", "kiosk", "tower"],
  oldtown: ["brick", "brick", "town", "shop", "shop", "chapel", "kiosk", "deco"],
  suburb: ["town", "town", "town", "green", "shop", "parking"],
  industrial: ["brick", "parking", "green", "kiosk", "deco"],
};

export function createDensifier(c: DenseCtx) {
  const { b, rand } = c;
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];
  const col = (...a: number[]) => rgb(pick(a));

  /** окна на двух фасадах, обращённых к камере */
  const windows = (x: number, z: number, w: number, d: number, y0: number, floors: number, fh: number, glass = 0x8ec5e8) => {
    for (let f = 0; f < floors; f++) {
      const y = y0 + f * fh + fh * 0.3;
      for (let k = -w / 2 + 0.9; k <= w / 2 - 0.7; k += 1.5) {
        const lit = rand() < 0.35;
        b.box(x + k, y, z + d / 2 + 0.03, 0.75, fh * 0.55, 0.08, rgb(lit ? 0xffdf9a : glass), lit ? LIT : NO_TEX);
      }
      for (let k = -d / 2 + 0.9; k <= d / 2 - 0.7; k += 1.5) {
        const lit = rand() < 0.35;
        b.box(x + w / 2 + 0.03, y, z + k, 0.08, fh * 0.55, 0.75, rgb(lit ? 0xffdf9a : glass), lit ? LIT : NO_TEX);
      }
    }
  };
  const awning = (x: number, z: number, w: number, y: number, color: number) => {
    const n = Math.max(3, Math.round(w / 0.7));
    for (let k = 0; k < n; k++) b.box(x - w / 2 + (w / n) * (k + 0.5), y, z + 0.55, w / n, 0.14, 1.1, rgb(k % 2 ? 0xf8fafc : color));
  };
  const roofStuff = (x: number, z: number, w: number, d: number, y: number) => {
    const r = rand();
    if (r < 0.3) b.box(x - w * 0.2, y, z - d * 0.2, 1.3, 0.8, 1, rgb(0xcbd5e1));
    else if (r < 0.5) {
      b.box(x, y, z, 1.4, 1.5, 1.4, rgb(0x8b5e3c), GROUND.wood);
      b.cone(x, y + 1.5, z, 1.2, 0.7, 8, rgb(0x7f1d1d));
    } else if (r < 0.65) {
      for (let k = -1; k <= 1; k++) b.box(x + k * 1.2, y + 0.1, z, 0.9, 0.12, d * 0.6, rgb(0x1e3a8a));
    } else if (r < 0.75) {
      b.box(x, y, z, 0.12, 2.6, 0.12, rgb(0x475569));
      b.box(x, y + 2.6, z, 0.25, 0.25, 0.25, rgb(0xff4444), LIT);
    } else if (r < 0.85) {
      b.box(x, y, z, w * 0.6, 0.35, d * 0.6, rgb(0x6d4c33));
      for (let k = -1; k <= 1; k++) b.cone(x + k * w * 0.18, y + 0.35, z, 0.55, 0.9, 6, rgb(0x37b24d));
    }
  };

  const build: Record<Kind, (x: number, y: number, z: number, w: number, d: number) => void> = {
    tower(x, y, z, w, d) {
      const floors = 4 + Math.floor(rand() * 4);
      const glass = pick([0x4a90b8, 0x3f7f7a, 0x5a6fa8, 0x9a7b4f]);
      b.box(x, y, z, w, 1.9, d, rgb(0x334155));
      for (let f = 0; f < floors; f++) {
        const yy = y + 1.9 + f * 1.8;
        b.box(x, yy, z, w - 0.25, 1.5, d - 0.25, rgb(glass), f % 3 === 1 ? LIT : NO_TEX);
        b.box(x, yy + 1.5, z, w, 0.3, d, rgb(0xe2e8f0));
      }
      const top = y + 1.9 + floors * 1.8;
      roofStuff(x, z, w, d, top);
    },
    deco(x, y, z, w, d) {
      // ступенчатый дом в стиле ар-деко
      const c1 = col(0xe7d3ae, 0xd9c3c3, 0xbfd1c4);
      let h = y;
      let s = 1;
      for (const step of [4.2, 2.8, 1.8]) {
        b.box(x, h, z, w * s, step, d * s, c1);
        windows(x, z, w * s, d * s, h, Math.floor(step / 1.4), 1.4, 0x6b8fb0);
        h += step;
        b.box(x, h, z, w * s + 0.2, 0.2, d * s + 0.2, rgb(0x8a6d4b));
        s *= 0.72;
      }
      b.cone(x, h, z, 0.5, 2.2, 6, rgb(0xd4a017));
    },
    brick(x, y, z, w, d) {
      const floors = 2 + Math.floor(rand() * 3);
      const h = floors * 1.9 + 0.3;
      const wall = col(0xb5543f, 0xc9744c, 0x9c6b56, 0xd9a15b, 0x7d8aa3, 0x8f9e74);
      b.box(x, y, z, w, h, d, wall);
      b.box(x, y + h, z, w + 0.35, 0.35, d + 0.35, rgb(0xe8dfd0));
      windows(x, z, w, d, y + 0.2, floors, 1.9);
      // балконы
      if (rand() < 0.6)
        for (let f = 1; f < floors; f++) {
          b.box(x, y + 0.2 + f * 1.9 + 0.25, z + d / 2 + 0.4, w * 0.7, 0.14, 0.8, rgb(0xe8dfd0));
          b.box(x, y + 0.2 + f * 1.9 + 0.35, z + d / 2 + 0.77, w * 0.7, 0.55, 0.08, rgb(0x334155));
        }
      roofStuff(x, z, w, d, y + h + 0.35);
    },
    town(x, y, z, w, d) {
      const wall = col(0xf2e3c6, 0xf6c9b4, 0xc7e0d8, 0xdcd3f0, 0xf9e29a, 0xbfd7f2);
      const roof = col(0xb23a32, 0x3f5d8a, 0x4f7a4a, 0x6b4a39);
      const h = rand() < 0.5 ? 2.4 : 3.8;
      b.box(x, y, z, w, h, d, wall);
      windows(x, z, w, d, y + 0.1, h > 3 ? 2 : 1, 1.8);
      // двускатная крыша ступенями
      for (let k = 0; k < 4; k++) b.box(x, y + h + k * 0.34, z, w + 0.3, 0.36, (d + 0.5) * (1 - k * 0.26), roof);
      b.box(x + w * 0.28, y + h + 0.5, z - d * 0.2, 0.45, 1.3, 0.45, rgb(0x8b4a3b));
      b.box(x - w * 0.2, y, z + d / 2 + 0.06, 0.8, 1.5, 0.1, rgb(0x6b4226), GROUND.wood);
    },
    shop(x, y, z, w, d) {
      const wall = col(0xf4f1ea, 0xffd6a5, 0xcdeac0, 0xffc9de, 0xbde0fe);
      const accent = pick([0xdc2626, 0x2563eb, 0x059669, 0xd97706, 0x7c3aed]);
      b.box(x, y, z, w, 3, d, wall);
      b.box(x, y + 0.3, z + d / 2 + 0.05, w * 0.72, 1.6, 0.1, rgb(0x9fd3f0), LIT);
      awning(x, z + d / 2, w * 0.85, y + 2.1, accent);
      b.box(x, y + 3, z, w + 0.25, 0.25, d + 0.25, rgb(accent));
      b.box(x, y + 3.25, z + d / 2 - 0.2, w * 0.6, 0.8, 0.2, rgb(accent));
      for (let k = -2; k <= 2; k++) b.box(x + k * w * 0.1, y + 3.45, z + d / 2 - 0.08, w * 0.055, 0.38, 0.06, rgb(0xfff7d6), LIT);
      // ящики с фруктами у входа
      if (rand() < 0.5)
        for (let k = -1; k <= 1; k += 2) {
          b.box(x + k * w * 0.3, y, z + d / 2 + 0.55, 0.8, 0.45, 0.6, rgb(0x92400e), GROUND.wood);
          b.box(x + k * w * 0.3, y + 0.45, z + d / 2 + 0.55, 0.65, 0.18, 0.45, col(0xf97316, 0xef4444, 0x84cc16));
        }
    },
    chapel(x, y, z, w, d) {
      const wall = col(0xf1e7d0, 0xe4d4c8);
      b.box(x, y, z, w, 3.4, d, wall);
      for (let k = 0; k < 4; k++) b.box(x, y + 3.4 + k * 0.32, z, w + 0.2, 0.34, d * (1 - k * 0.26), rgb(0x41665a));
      const tx = x - w / 2 + 1.1;
      b.box(tx, y, z + d / 2 - 1.1, 2, 7, 2, wall);
      b.cone(tx, y + 7, z + d / 2 - 1.1, 1.6, 3, 4, rgb(0x41665a));
      b.box(tx, y + 5.3, z + d / 2 - 0.07, 1.1, 1.1, 0.08, rgb(0xfffbeb), LIT);
      b.box(tx, y + 5.85, z + d / 2 - 0.01, 0.08, 0.45, 0.04, rgb(0x111827));
      b.box(tx + 0.16, y + 5.82, z + d / 2 - 0.01, 0.32, 0.08, 0.04, rgb(0x111827));
      windows(x + 1, z, w - 2.4, d, y + 0.4, 1, 2.6, 0xc084fc);
    },
    parking(x, y, z, w, d) {
      b.flat(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + 0.04, rgb(0x4b5563), GROUND.asphalt);
      for (let k = -w / 2 + 0.2; k <= w / 2; k += 2.2) b.box(x + k, y + 0.04, z, 0.12, 0.03, d * 0.75, rgb(0xf1f5f9));
      for (let k = -w / 2 + 1.3; k < w / 2 - 1; k += 2.2) {
        if (rand() < 0.3) continue;
        const body = col(0xef4444, 0x3b82f6, 0xf8fafc, 0x111827, 0x22c55e, 0xf59e0b);
        b.box(x + k, y + 0.25, z, 1.45, 0.65, 2.9, body);
        b.box(x + k, y + 0.9, z - 0.15, 1.3, 0.55, 1.5, rgb(0x33475b));
        b.box(x + k, y + 1.45, z - 0.15, 1.32, 0.1, 1.4, body);
      }
      b.box(x - w / 2 + 0.5, y, z + d / 2 - 0.5, 0.18, 2, 0.18, rgb(0x334155));
      b.box(x - w / 2 + 0.5, y + 2, z + d / 2 - 0.5, 1, 1, 0.14, rgb(0x2563eb), LIT);
    },
    kiosk(x, y, z, w, d) {
      const c1 = pick([0xdc2626, 0x0ea5e9, 0x16a34a, 0xea580c]);
      const s = Math.min(w, d, 3.4);
      b.box(x, y, z, s, 2.2, s, rgb(0xf8fafc));
      b.box(x, y + 0.9, z + s / 2 + 0.04, s * 0.7, 0.9, 0.08, rgb(0x1f2937));
      b.cone(x, y + 2.2, z, s * 0.9, 1.1, 8, rgb(c1), rgb(0xffffff));
      // столики рядом
      for (const k of [-1, 1]) {
        const tx = x + k * (s / 2 + 1);
        if (w < s + 2.6) break;
        b.box(tx, y, z, 0.12, 0.8, 0.12, rgb(0x475569));
        b.box(tx, y + 0.8, z, 0.9, 0.1, 0.9, rgb(0xfef3c7));
      }
    },
    green(x, y, z, w, d) {
      // огород с теплицей
      b.flat(x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + 0.04, rgb(0x7c5a3a), GROUND.gravel);
      for (let k = -w / 2 + 0.6; k < 0; k += 1.1)
        for (let m = -d / 2 + 0.6; m < d / 2; m += 0.9) b.box(x + k, y, z + m, 0.55, 0.3 + rand() * 0.3, 0.55, col(0x22c55e, 0x65a30d, 0x16a34a));
      b.box(x + w / 4, y, z, w * 0.42, 1.5, d * 0.8, rgb(0xcffafe));
      for (let k = 0; k < 3; k++) b.box(x + w / 4, y + 1.5 + k * 0.25, z, w * 0.42 * (1 - k * 0.3), 0.26, d * 0.8, rgb(0xa5f3fc));
    },
  };

  /** заполнить свободные места внутри прямоугольника квартала */
  function infill(zone: Zone, x0: number, x1: number, z0: number, z1: number) {
    const mix = MIX[zone];
    if (!mix || x1 - x0 < 6 || z1 - z0 < 6) return;
    for (let z = z0 + 0.4; z < z1 - 4; z += 2.2)
      for (let x = x0 + 0.4; x < x1 - 4; x += 2.2) {
        const w = 4 + rand() * 3.4;
        const d = 4 + rand() * 2.6;
        const f = { x0: x, x1: x + w, z0: z, z1: z + d };
        if (f.x1 > x1 || f.z1 > z1 + 0.4 || !c.free(f, 0.7)) continue;
        // немного воздуха для деревьев и скамеек
        if (rand() < 0.07) {
          c.tree(x + w / 2, z + d / 2);
          continue;
        }
        const kind = pick(mix);
        const cx = x + w / 2;
        const cz = z + d / 2;
        const y = Math.max(c.ground(f.x0, f.z0), c.ground(f.x1, f.z1), c.ground(f.x1, f.z0), c.ground(f.x0, f.z1)) + 0.1;
        const low = Math.min(c.ground(f.x0, f.z0), c.ground(f.x1, f.z1), c.ground(f.x1, f.z0), c.ground(f.x0, f.z1));
        if (y - low > 0.3) b.box(cx, low - 0.2, cz, w, y - low + 0.2, d, rgb(0xb8b2a6), GROUND.stone);
        build[kind](cx, y, cz, w - 0.3, d - 0.3);
        const open = kind === "parking" || kind === "green";
        c.world.box(f.x0 + 0.3, f.x1 - 0.3, f.z0 + 0.3, f.z1 - 0.3);
        if (!open) c.footprints.push({ ...f, tone: kind === "tower" || kind === "deco" ? 1 : 0 });
        x += w - 1.4;
      }
  }

  /** киоски, остановки, клумбы, автоматы и афиши на тротуарах */
  function sidewalks() {
    const skip = (x: number, z: number) =>
      Math.abs(x - RAIL_X) < 10 || (z > RIVER.z0 - 8 && z < RIVER.z1 + 8) || (x > CANAL.x0 - 8 && x < CANAL.x1 + 8) || (x > -62 && x < 52 && z > 30 && z < 66);
    const items: ((x: number, y: number, z: number, alongX: boolean) => void)[] = [
      (x, y, z, ax) => {
        // остановка
        b.box(x, y + 2.3, z, ax ? 3.6 : 1.3, 0.14, ax ? 1.3 : 3.6, col(0x0ea5e9, 0x16a34a, 0xf59e0b));
        for (const k of [-1.6, 1.6]) b.box(x + (ax ? k : 0), y, z + (ax ? 0 : k), 0.12, 2.3, 0.12, rgb(0x475569));
        b.box(x, y + 0.45, z, ax ? 2.4 : 0.5, 0.12, ax ? 0.5 : 2.4, rgb(0x92400e), GROUND.wood);
      },
      (x, y, z) => {
        // торговый автомат
        b.box(x, y, z, 0.9, 1.8, 0.8, col(0xdc2626, 0x2563eb, 0x7c3aed));
        b.box(x, y + 0.7, z + 0.41, 0.65, 0.9, 0.04, rgb(0xe0f2fe), LIT);
      },
      (x, y, z) => {
        // афишная тумба
        b.box(x, y, z, 0.85, 2.1, 0.85, rgb(0x14532d));
        b.box(x, y + 0.5, z + 0.44, 0.65, 1.2, 0.04, col(0xfde047, 0xfb7185, 0x93c5fd));
        b.cone(x, y + 2.1, z, 0.75, 0.55, 8, rgb(0x14532d));
      },
      (x, y, z, ax) => {
        // цветочные кадки
        for (const k of [-0.9, 0.9]) {
          const px = x + (ax ? k : 0);
          const pz = z + (ax ? 0 : k);
          b.box(px, y, pz, 0.8, 0.55, 0.8, rgb(0x78716c), GROUND.stone);
          b.cone(px, y + 0.55, pz, 0.55, 0.65, 6, col(0x22c55e, 0xf472b6, 0xfacc15));
        }
      },
      (x, y, z) => {
        // лоток с мороженым или шаурмой
        b.box(x, y, z, 1.6, 0.95, 1, col(0xfef3c7, 0xbae6fd));
        b.box(x, y + 0.95, z, 0.1, 1.2, 0.1, rgb(0x475569));
        b.cone(x, y + 2, z, 1.3, 0.65, 8, col(0xef4444, 0x0ea5e9, 0x22c55e), rgb(0xffffff));
      },
    ];
    for (const e of EDGES) {
      if (e.kind !== "street") continue;
      const alongX = Math.abs(e.pts[1].z - e.pts[0].z) < 0.1;
      for (let s = 14; s < e.len - 12; s += 11) {
        if (rand() < 0.35) continue;
        const p = pointOn(e, s);
        const side = rand() < 0.5 ? -1 : 1;
        const x = p.x + (alongX ? 0 : side * 7.1);
        const z = p.z + (alongX ? side * 7.1 : 0);
        if (skip(x, z) || c.world.overlaps(x - 1.6, x + 1.6, z - 1.6, z + 1.6)) continue;
        pick(items)(x, c.ground(x, z) + 0.14, z, alongX);
        c.world.circle(x, z, 0.45);
      }
    }
  }

  return { infill, sidewalks };
}

export type { RGB };
