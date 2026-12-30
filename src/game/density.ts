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

type Kind =
  | "tower" | "brick" | "town" | "shop" | "chapel" | "parking" | "kiosk" | "green" | "deco"
  | "panel" | "hotel" | "bank" | "theater" | "market" | "hospital" | "fire" | "school" | "asia" | "cinema"
  | "terrace" | "rotunda" | "clock" | "bakery" | "gym" | "loft" | "twin" | "showroom" | "library" | "cottage" | "windmill" | "depot" | "arcade";

const MIX: Partial<Record<Zone, Kind[]>> = {
  downtown: ["tower", "deco", "brick", "shop", "parking", "kiosk", "hotel", "bank", "theater", "rotunda", "twin", "cinema", "showroom", "arcade", "terrace", "clock", "gym"],
  oldtown: ["brick", "town", "shop", "chapel", "kiosk", "deco", "theater", "market", "asia", "school", "clock", "bakery", "library", "cottage", "hospital", "terrace", "arcade"],
  suburb: ["town", "cottage", "green", "shop", "parking", "school", "bakery", "panel", "windmill", "fire", "market", "cottage", "town", "asia"],
  industrial: ["brick", "parking", "green", "kiosk", "loft", "depot", "gym", "fire", "panel", "showroom", "depot"],
};

/** мелкие постройки для просветов между домами */
type Small = "shed" | "stall" | "garage" | "statue" | "foodtruck" | "billboard" | "booth" | "tiny" | "tank" | "pool" | "clockpost" | "gazebo" | "bikes" | "power";
const SMALL: Record<string, Small[]> = {
  downtown: ["stall", "foodtruck", "billboard", "booth", "statue", "clockpost", "bikes", "tiny", "power"],
  oldtown: ["stall", "statue", "booth", "tiny", "gazebo", "clockpost", "bikes", "foodtruck", "shed"],
  suburb: ["shed", "garage", "pool", "tiny", "gazebo", "garage", "bikes", "shed"],
  industrial: ["shed", "tank", "power", "garage", "billboard", "tank", "foodtruck"],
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

  const build = {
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
  } as Record<Kind, (x: number, y: number, z: number, w: number, d: number) => void>;

  const roofRim = (x: number, z: number, w: number, d: number, y: number, c: number) => b.box(x, y, z, w + 0.3, 0.3, d + 0.3, rgb(c));
  const door = (x: number, z: number, d: number, y: number, c = 0x3f2a1d, w = 1) => b.box(x, y, z + d / 2 + 0.07, w, 1.6, 0.1, rgb(c));
  const columns = (x: number, z: number, w: number, d: number, y: number, h: number, c = 0xf1f5f9) => {
    for (let k = -w / 2 + 0.45; k <= w / 2 - 0.3; k += 1.15) b.box(x + k, y, z + d / 2 + 0.35, 0.32, h, 0.32, rgb(c), GROUND.stone);
    b.box(x, y + h, z + d / 2 + 0.2, w, 0.4, 0.8, rgb(c), GROUND.stone);
  };
  const marquee = (x: number, z: number, w: number, y: number, a: number, c: number) => {
    b.box(x, y, z + 0.5, w * 0.8, 0.7, 1, rgb(a));
    for (let k = -w * 0.36; k <= w * 0.36; k += 0.5) b.box(x + k, y + 0.25, z + 1.02, 0.2, 0.2, 0.05, rgb(c), LIT);
  };
  /** восьмигранный объём из двух повёрнутых коробок */
  const octo = (x: number, y: number, z: number, s: number, h: number, c: RGB, layer = NO_TEX) => {
    b.box(x, y, z, s, h, s * 0.6, c, layer);
    b.box(x, y, z, s * 0.6, h - 0.01, s, c, layer);
    b.box(x, y, z, s * 0.72, h - 0.02, s * 0.72, c, layer, Math.PI / 4);
  };

  const extra: Record<Exclude<Kind, "tower" | "deco" | "brick" | "town" | "shop" | "chapel" | "parking" | "kiosk" | "green">, (x: number, y: number, z: number, w: number, d: number) => void> = {
    panel(x, y, z, w, d) {
      // панельная высотка с цветными балконами
      const floors = 5 + Math.floor(rand() * 3);
      const accent = col(0x60a5fa, 0xf472b6, 0x4ade80, 0xfbbf24);
      b.box(x, y, z, w, floors * 1.35, d * 0.8, col(0xe7e5e4, 0xd6d3d1, 0xcbd5e1));
      windows(x, z, w, d * 0.8, y, floors, 1.35);
      for (let f = 1; f < floors; f++) for (let k = -1; k <= 1; k += 2) b.box(x + k * w * 0.27, y + f * 1.35, z + d * 0.4 + 0.3, w * 0.28, 0.55, 0.5, accent);
      b.box(x - w * 0.2, y + floors * 1.35, z, 1.4, 0.9, 1.4, rgb(0x94a3b8));
    },
    hotel(x, y, z, w, d) {
      const wall = col(0xf9d5c2, 0xfef3c7, 0xdbeafe);
      b.box(x, y, z, w, 7.6, d, wall);
      windows(x, z, w, d, y + 1.8, 3, 1.9);
      marquee(x, z + d / 2, w, y + 1.9, 0x9f1239, 0xfde68a);
      door(x, z, d, y, 0x7f1d1d, 1.6);
      roofRim(x, z, w, d, y + 7.6, 0x9f1239);
      for (let k = 0; k < 5; k++) b.box(x - w * 0.3 + k * w * 0.15, y + 8, z + d / 2 - 0.3, w * 0.09, 1, 0.18, rgb(0xfb7185), LIT);
    },
    bank(x, y, z, w, d) {
      b.box(x, y, z - 0.3, w, 4.6, d - 0.6, rgb(0xd6d3d1), GROUND.stone);
      columns(x, z - 0.4, w, d - 0.6, y, 3.6);
      for (let k = 0; k < 3; k++) b.box(x, y + 4.6 + k * 0.4, z - 0.3, w * (1 - k * 0.3), 0.42, d - 0.6, rgb(0xa8a29e), GROUND.stone);
      b.box(x, y + 4.75, z + d / 2 - 0.55, 1, 0.8, 0.1, rgb(0x15803d), LIT);
    },
    theater(x, y, z, w, d) {
      b.box(x, y, z, w, 4.4, d, col(0x7f1d1d, 0x581c87, 0x1e3a8a));
      columns(x, z - 0.35, w * 0.8, d, y, 2.6, 0xfbbf77);
      marquee(x, z + d / 2, w, y + 3.1, 0x111827, 0xfef08a);
      b.cone(x, y + 4.4, z, Math.min(w, d) * 0.62, 2.2, 8, rgb(0xb45309), rgb(0x92400e));
    },
    market(x, y, z, w, d) {
      // крытый рынок: полосатые прилавки под общей крышей
      for (const dx of [-w / 2 + 0.2, w / 2 - 0.2]) for (const dz of [-d / 2 + 0.2, d / 2 - 0.2]) b.box(x + dx, y, z + dz, 0.25, 2.8, 0.25, rgb(0x6d4729));
      for (let k = 0; k < 8; k++) b.box(x - w / 2 + (w / 8) * (k + 0.5), y + 2.8, z, w / 8, 0.3 + (k % 2) * 0.1, d, rgb(k % 2 ? 0xf8fafc : 0x16a34a));
      for (let i = -1; i <= 1; i++)
        for (const dz of [-d * 0.22, d * 0.22]) {
          b.box(x + i * w * 0.3, y, z + dz, w * 0.22, 0.8, 1, rgb(0x92400e), GROUND.wood);
          for (let k = -1; k <= 1; k++) b.box(x + i * w * 0.3 + k * 0.35, y + 0.8, z + dz, 0.3, 0.28, 0.7, col(0xf97316, 0xef4444, 0x84cc16, 0xfacc15, 0xa855f7));
        }
    },
    hospital(x, y, z, w, d) {
      b.box(x, y, z, w, 5.8, d, rgb(0xf8fafc));
      windows(x, z, w, d, y + 1.8, 2, 1.9);
      door(x, z, d, y, 0x0ea5e9, 2);
      b.box(x, y + 5.8, z + d / 2 - 0.2, 2.2, 2.2, 0.3, rgb(0xffffff));
      b.box(x, y + 6.55, z + d / 2 - 0.02, 1.6, 0.55, 0.08, rgb(0xef4444), LIT);
      b.box(x, y + 6.03, z + d / 2 - 0.01, 0.55, 1.6, 0.06, rgb(0xef4444), LIT);
    },
    fire(x, y, z, w, d) {
      b.box(x, y, z, w, 3.6, d, rgb(0xb91c1c));
      for (const k of [-0.24, 0.24]) {
        b.box(x + k * w, y, z + d / 2 + 0.05, w * 0.4, 2.5, 0.1, rgb(0xe5e7eb));
        for (let m = 1; m < 5; m++) b.box(x + k * w, y + m * 0.5, z + d / 2 + 0.11, w * 0.4, 0.07, 0.03, rgb(0x64748b));
      }
      roofRim(x, z, w, d, y + 3.6, 0xfef3c7);
      b.box(x + w / 2 - 0.9, y + 3.9, z - d / 2 + 0.9, 1.4, 4.2, 1.4, rgb(0xb91c1c));
      b.cone(x + w / 2 - 0.9, y + 8.1, z - d / 2 + 0.9, 1.2, 1.2, 4, rgb(0x1f2937));
    },
    school(x, y, z, w, d) {
      b.box(x, y, z, w, 4, d * 0.7, col(0xfdba74, 0xfde68a));
      windows(x, z, w, d * 0.7, y + 0.1, 2, 1.9);
      door(x, z, d * 0.7, y, 0x1d4ed8, 1.4);
      roofRim(x, z, w, d * 0.7, y + 4, 0x9a3412);
      b.box(x - w / 2 + 0.6, y, z + d / 2 - 0.3, 0.14, 4.5, 0.14, rgb(0x94a3b8));
      b.box(x - w / 2 + 1.3, y + 3.7, z + d / 2 - 0.3, 1.3, 0.8, 0.06, rgb(0x2563eb));
      for (let k = 0; k < 3; k++) b.box(x + w * 0.15 + k * 0.8, y, z + d / 2 - 0.4, 0.5, 0.5 + k * 0.3, 0.5, col(0xef4444, 0x22c55e, 0x3b82f6));
    },
    asia(x, y, z, w, d) {
      let h = y;
      let s = 1;
      for (let f = 0; f < 3; f++) {
        b.box(x, h, z, w * s * 0.82, 1.7, d * s * 0.82, col(0xfef2e2, 0xfee2e2));
        windows(x, z, w * s * 0.82, d * s * 0.82, h, 1, 1.7, 0x92400e);
        h += 1.7;
        b.box(x, h, z, w * s + 0.3, 0.28, d * s + 0.3, rgb(0xb91c1c));
        b.box(x, h + 0.28, z, w * s * 0.85, 0.22, d * s * 0.85, rgb(0x7f1d1d));
        h += 0.5;
        s *= 0.78;
      }
      for (const k of [-0.36, 0.36]) b.box(x + k * w, y + 1.1, z + d * 0.41 + 0.25, 0.4, 0.55, 0.4, rgb(0xef4444), LIT);
    },
    cinema(x, y, z, w, d) {
      b.box(x, y, z, w, 5, d, rgb(0x312e81));
      marquee(x, z + d / 2, w, y + 2.4, 0xdb2777, 0xffffff);
      door(x, z, d, y, 0xfbbf77, 2.4);
      b.box(x - w / 2 + 0.6, y + 3.2, z + d / 2 + 0.15, 0.7, 4, 0.3, rgb(0xdb2777), LIT);
      for (let k = 0; k < 4; k++) b.box(x - w * 0.12 + k * 1.1, y + 3.5, z + d / 2 + 0.05, 0.8, 1.2, 0.06, col(0xfde047, 0x67e8f9, 0xf472b6, 0x86efac), LIT);
    },
    terrace(x, y, z, w, d) {
      // ступенчатый дом с садами на уступах
      const wall = col(0xf5f5f4, 0xe0f2fe, 0xfef9c3);
      for (let f = 0; f < 4; f++) {
        const dd = d - f * d * 0.19;
        const cz = z - (d - dd) / 2;
        b.box(x, y + f * 1.6, cz, w - f * 0.4, 1.6, dd, wall);
        windows(x, cz, w - f * 0.4, dd, y + f * 1.6, 1, 1.6);
        for (let k = -1; k <= 1; k++) b.cone(x + k * w * 0.28, y + (f + 1) * 1.6, cz + dd / 2 - 0.35, 0.4, 0.75, 6, col(0x22c55e, 0x16a34a, 0x65a30d));
      }
    },
    rotunda(x, y, z, w, d) {
      const s = Math.min(w, d);
      const glass = col(0x38bdf8, 0x2dd4bf, 0x818cf8);
      const floors = 4 + Math.floor(rand() * 4);
      for (let f = 0; f < floors; f++) {
        octo(x, y + f * 1.7, z, s, 1.4, glass, f % 2 ? LIT : NO_TEX);
        octo(x, y + f * 1.7 + 1.4, z, s + 0.25, 0.3, rgb(0xf1f5f9));
      }
      b.cone(x, y + floors * 1.7, z, s * 0.4, 2.4, 8, rgb(0x94a3b8));
    },
    clock(x, y, z, w, d) {
      b.box(x, y, z, w, 3, d, col(0xd9a15b, 0xc9744c));
      windows(x, z, w, d, y + 0.3, 1, 2.6);
      roofRim(x, z, w, d, y + 3, 0xf1e7d0);
      b.box(x, y + 3.3, z, 2.4, 5, 2.4, rgb(0xf1e7d0), GROUND.stone);
      b.box(x, y + 6.4, z + 1.24, 1.5, 1.5, 0.08, rgb(0xfffbeb), LIT);
      b.box(x, y + 7.1, z + 1.3, 0.1, 0.6, 0.04, rgb(0x111827));
      b.box(x + 0.24, y + 7.08, z + 1.3, 0.5, 0.1, 0.04, rgb(0x111827));
      b.cone(x, y + 8.3, z, 2.1, 2.4, 4, rgb(0x166534));
    },
    bakery(x, y, z, w, d) {
      b.box(x, y, z, w, 2.8, d, col(0xfde8c8, 0xfce7f3));
      b.box(x, y + 0.4, z + d / 2 + 0.05, w * 0.7, 1.4, 0.1, rgb(0xfef3c7), LIT);
      awning(x, z + d / 2, w * 0.85, y + 2.1, 0xb45309);
      roofRim(x, z, w, d, y + 2.8, 0x92400e);
      for (let k = 0; k < 5; k++) b.box(x - 1.1 + k * 0.55, y + 3.1 + Math.sin((k / 4) * Math.PI) * 0.45, z + d / 2 - 0.5, 0.7, 0.75, 0.7, rgb(k % 2 ? 0xd97706 : 0xf59e0b));
    },
    gym(x, y, z, w, d) {
      b.box(x, y, z, w, 3.8, d, rgb(0x334155));
      b.box(x, y + 0.4, z + d / 2 + 0.05, w * 0.82, 2.2, 0.1, rgb(0x67e8f9), LIT);
      for (let k = -w * 0.3; k <= w * 0.3; k += w * 0.2) b.box(x + k, y + 0.4, z + d / 2 + 0.11, 0.1, 2.2, 0.04, rgb(0x1f2937));
      b.box(x, y + 3.8, z, 3, 0.25, 0.25, rgb(0xf97316));
      for (const k of [-1.5, 1.5]) b.box(x + k, y + 3.8, z, 0.5, 1.2, 1.2, rgb(0x111827));
    },
    loft(x, y, z, w, d) {
      b.box(x, y, z, w, 5, d, col(0x8d5f4c, 0x6b7280), GROUND.stone);
      for (let f = 0; f < 2; f++) for (let k = -w / 2 + 1; k < w / 2 - 0.6; k += 1.7) b.box(x + k, y + 0.7 + f * 2.2, z + d / 2 + 0.05, 1.2, 1.5, 0.08, rgb(0x93c5fd), rand() < 0.4 ? LIT : NO_TEX);
      for (let k = -1; k <= 1; k++) b.box(x + k * w * 0.3, y + 5, z, w * 0.22, 0.8, d * 0.9, rgb(0x475569));
      b.box(x + w * 0.32, y + 5, z - d * 0.3, 0.8, 4, 0.8, rgb(0x9a3412));
      // мурал на торце
      for (let k = 0; k < 6; k++) b.box(x + w / 2 + 0.05, y + 0.8 + (k % 3) * 1.1, z - d * 0.3 + Math.floor(k / 3) * d * 0.45, 0.06, 1, d * 0.35, col(0xf43f5e, 0x22d3ee, 0xfacc15, 0xa855f7));
    },
    twin(x, y, z, w, d) {
      const glass = col(0x0ea5e9, 0x6366f1, 0x14b8a6);
      b.box(x, y, z, w, 1.8, d, rgb(0x1e293b));
      for (const k of [-1, 1]) {
        const h = 7 + rand() * 4;
        b.box(x + k * w * 0.27, y + 1.8, z, w * 0.38, h, d * 0.75, glass);
        for (let f = 1; f < h / 1.5; f++) b.box(x + k * w * 0.27, y + 1.8 + f * 1.5, z, w * 0.39, 0.12, d * 0.77, rgb(0xe2e8f0));
        b.box(x + k * w * 0.27, y + 1.8 + h, z, 0.12, 2, 0.12, rgb(0x94a3b8));
      }
      b.box(x, y + 5.4, z, w * 0.3, 0.7, 0.9, rgb(0xe2e8f0));
    },
    showroom(x, y, z, w, d) {
      b.box(x, y, z - d * 0.25, w, 3.4, d * 0.5, rgb(0xe2e8f0));
      b.box(x, y + 3.4, z, w + 0.3, 0.35, d, col(0xe11d48, 0x2563eb, 0x111827));
      for (const dx of [-w / 2 + 0.2, w / 2 - 0.2]) b.box(x + dx, y, z + d / 2 - 0.2, 0.18, 3.4, 0.18, rgb(0x64748b));
      const body = col(0xef4444, 0x3b82f6, 0xfacc15);
      b.box(x, y + 0.1, z + d * 0.2, 3, 0.2, 2, rgb(0x94a3b8));
      b.box(x, y + 0.55, z + d * 0.2, 2.6, 0.6, 1.3, body);
      b.box(x - 0.1, y + 1.15, z + d * 0.2, 1.3, 0.5, 1.2, rgb(0x33475b));
    },
    library(x, y, z, w, d) {
      b.box(x, y, z, w, 4, d, rgb(0x9a6b4a), GROUND.wood);
      windows(x, z, w, d, y + 0.2, 1, 3.4, 0xfde68a);
      roofRim(x, z, w, d, y + 4, 0x4a2c1a);
      // раскрытая книга на крыше
      for (const k of [-1, 1]) {
        b.box(x + k * 0.8, y + 4.3, z, 1.5, 0.35, 2, rgb(0x1d4ed8));
        b.box(x + k * 0.75, y + 4.65, z, 1.35, 0.15, 1.8, rgb(0xfefce8));
      }
    },
    cottage(x, y, z, w, d) {
      const s = 0.78;
      b.box(x - w * 0.08, y, z - d * 0.08, w * s, 2.2, d * s, col(0xfef3c7, 0xdcfce7, 0xfae8ff, 0xffedd5));
      windows(x - w * 0.08, z - d * 0.08, w * s, d * s, y, 1, 2.2);
      const roof = col(0x9f3a2c, 0x334155, 0x3f6212);
      for (let k = 0; k < 5; k++) b.box(x - w * 0.08, y + 2.2 + k * 0.3, z - d * 0.08, w * s + 0.4, 0.32, (d * s + 0.6) * (1 - k * 0.2), roof);
      // палисадник
      for (let k = -w / 2 + 0.2; k < w / 2; k += 0.55) b.box(x + k, y, z + d / 2 - 0.1, 0.12, 0.6, 0.12, rgb(0xf8fafc));
      for (let k = 0; k < 6; k++) b.box(x - w * 0.4 + k * w * 0.16, y, z + d / 2 - 0.55, 0.3, 0.35, 0.3, col(0xf472b6, 0xfacc15, 0xf87171, 0xa78bfa));
    },
    windmill(x, y, z, w, d) {
      const s = Math.min(w, d) * 0.55;
      for (let k = 0; k < 3; k++) octo(x, y + k * 1.7, z, s * (1.3 - k * 0.18), 1.7, rgb(0xf5f0e1));
      b.cone(x, y + 5.1, z, s * 0.75, 1.5, 8, rgb(0x9f3a2c));
      const hz = z + s * 0.75;
      b.box(x, y + 4.4, hz, 5, 0.3, 0.12, rgb(0x6d4729));
      b.box(x, y + 2.1, hz, 0.3, 4.9, 0.12, rgb(0x6d4729));
      b.box(x, y + 4.35, hz + 0.1, 0.5, 0.45, 0.2, rgb(0x3f2a1d));
    },
    depot(x, y, z, w, d) {
      b.box(x, y, z, w, 2.6, d, col(0x64748b, 0x0f766e, 0x9a3412));
      for (let k = 0; k < 4; k++) b.box(x, y + 2.6 + k * 0.28, z, w, 0.3, d * (1 - k * 0.24), rgb(0x94a3b8));
      b.box(x, y, z + d / 2 + 0.05, w * 0.5, 2, 0.1, rgb(0xfacc15));
      for (let k = 0; k < 3; k++) b.box(x - w / 2 + 0.6 + k * 1.1, y, z + d / 2 - 0.2, 0.9, 0.9, 0.9, rgb(0xc58b4e), GROUND.wood);
    },
    arcade(x, y, z, w, d) {
      // торговая галерея с вывесками
      b.box(x, y, z - 0.3, w, 4.6, d - 0.6, col(0xf1f5f9, 0xfef3c7));
      windows(x, z - 0.3, w, d - 0.6, y + 2.3, 1, 2);
      const n = 3;
      for (let k = 0; k < n; k++) {
        const px = x - w / 2 + (w / n) * (k + 0.5);
        const c = [0xe11d48, 0x0ea5e9, 0x16a34a, 0xd97706, 0x7c3aed][Math.floor(rand() * 5)];
        b.box(px, y + 0.2, z + d / 2 - 0.55, w / n - 0.4, 1.4, 0.08, rgb(0xbfe3ff), LIT);
        b.box(px, y + 1.75, z + d / 2 - 0.2, w / n - 0.2, 0.18, 0.8, rgb(c));
        b.box(px, y + 2.0, z + d / 2 - 0.5, w / n - 0.6, 0.35, 0.1, rgb(c), LIT);
      }
      roofStuff(x, z, w, d, y + 4.6);
    },
  };
  Object.assign(build, extra);

  const small: Record<Small, (x: number, y: number, z: number) => void> = {
    shed(x, y, z) {
      b.box(x, y, z, 2.2, 1.7, 1.8, col(0x9a6b4a, 0x6b7f94, 0x7f9a6a), GROUND.wood);
      b.box(x, y + 1.7, z, 2.5, 0.2, 2.1, rgb(0x7f1d1d));
      door(x, z, 1.8, y, 0x3f2a1d, 0.7);
    },
    stall(x, y, z) {
      b.box(x, y, z, 2, 0.9, 1.1, rgb(0x92400e), GROUND.wood);
      for (const k of [-0.9, 0.9]) b.box(x + k, y + 0.9, z - 0.4, 0.1, 1.2, 0.1, rgb(0x475569));
      awning(x, z - 0.5, 2.3, y + 2.1, pick([0xdc2626, 0x2563eb, 0x059669]));
      for (let k = -2; k <= 2; k++) b.box(x + k * 0.35, y + 0.9, z + 0.1, 0.28, 0.25, 0.5, col(0xf97316, 0x84cc16, 0xef4444, 0xfde047));
    },
    garage(x, y, z) {
      b.box(x, y, z, 2.6, 1.9, 2.4, col(0xd6d3d1, 0xbfdbfe, 0xfecaca));
      b.box(x, y, z + 1.23, 2, 1.45, 0.06, rgb(0xf8fafc));
      for (let k = 1; k < 4; k++) b.box(x, y + k * 0.36, z + 1.27, 2, 0.05, 0.02, rgb(0x64748b));
      b.box(x, y + 1.9, z, 2.8, 0.18, 2.6, rgb(0x334155));
    },
    statue(x, y, z) {
      b.box(x, y, z, 1.4, 0.8, 1.4, rgb(0xb8b2a6), GROUND.stone);
      const c = col(0x4d7c6f, 0x8a6d4b, 0x9ca3af);
      b.box(x, y + 0.8, z, 0.5, 1.2, 0.35, c);
      b.box(x, y + 2, z, 0.4, 0.4, 0.4, c);
      b.box(x + 0.45, y + 1.6, z, 0.6, 0.18, 0.18, c);
      for (const k of [-1, 1]) b.cone(x + k, y, z + 0.6, 0.3, 0.7, 6, rgb(0x2f9e44));
    },
    foodtruck(x, y, z) {
      const c = col(0xf43f5e, 0x22d3ee, 0xfacc15, 0x8b5cf6);
      b.box(x, y + 0.35, z, 2.8, 1.6, 1.5, c);
      b.box(x + 1.7, y + 0.35, z, 0.7, 1.1, 1.45, rgb(0xf8fafc));
      b.box(x - 0.2, y + 1, z + 0.78, 1.6, 0.7, 0.06, rgb(0xfef9c3), LIT);
      awning(x - 0.2, z + 0.5, 2, y + 1.85, 0xf8a5c2);
      for (const k of [-0.9, 1.4]) b.box(x + k, y, z + 0.72, 0.6, 0.6, 0.2, rgb(0x111827));
    },
    billboard(x, y, z) {
      for (const k of [-0.9, 0.9]) b.box(x + k, y, z, 0.18, 2.4, 0.18, rgb(0x475569));
      b.box(x, y + 2.4, z, 3, 1.8, 0.16, rgb(0x0f172a));
      const c = pick([0xe11d48, 0x2563eb, 0x7c3aed, 0x0d9488]);
      b.box(x, y + 2.55, z + 0.1, 2.75, 1.5, 0.05, rgb(c), LIT);
      b.box(x - 0.4, y + 3.3, z + 0.14, 1.5, 0.3, 0.03, rgb(0xffffff), LIT);
      b.box(x + 0.2, y + 2.85, z + 0.14, 2, 0.16, 0.03, rgb(0xffffff), LIT);
    },
    booth(x, y, z) {
      b.box(x, y, z, 0.9, 2.2, 0.9, rgb(0xdc2626));
      b.box(x, y + 0.5, z + 0.47, 0.6, 1.3, 0.04, rgb(0xbae6fd), LIT);
      b.box(x, y + 2.2, z, 1, 0.25, 1, rgb(0x991b1b));
      b.box(x + 1.1, y, z, 0.7, 1.1, 0.6, rgb(0x1d4ed8));
    },
    tiny(x, y, z) {
      b.box(x, y, z, 2.3, 1.9, 2.1, col(0xfbcfe8, 0xbbf7d0, 0xbfdbfe, 0xfde68a, 0xddd6fe));
      b.cone(x, y + 1.9, z, 1.95, 1.3, 4, col(0x9f3a2c, 0x1e3a8a, 0x365314));
      door(x, z, 2.1, y, 0x6b4226, 0.65);
      b.box(x + 0.65, y + 0.8, z + 1.08, 0.55, 0.55, 0.05, rgb(0xfef08a), LIT);
    },
    tank(x, y, z) {
      octo(x, y, z, 2.2, 2, col(0x94a3b8, 0xb45309, 0x0f766e));
      b.box(x, y + 2, z, 0.4, 0.5, 0.4, rgb(0x475569));
      b.box(x + 1.35, y, z, 0.2, 1.4, 0.2, rgb(0xfacc15));
    },
    pool(x, y, z) {
      b.box(x, y, z, 2.8, 0.45, 2.2, rgb(0xf1f5f9));
      b.box(x, y + 0.46, z, 2.4, 0.03, 1.8, rgb(0x22c1e8));
      b.box(x + 0.5, y + 0.5, z + 0.3, 0.55, 0.2, 0.55, rgb(0xf97316));
      b.box(x - 1.2, y, z + 1.45, 0.5, 0.3, 1, rgb(0xf472b6));
    },
    clockpost(x, y, z) {
      b.box(x, y, z, 0.22, 2.8, 0.22, rgb(0x1f2937));
      b.box(x, y + 2.8, z, 1, 1, 0.45, rgb(0x1f2937));
      b.box(x, y + 2.92, z + 0.25, 0.75, 0.75, 0.04, rgb(0xfffbeb), LIT);
      for (const k of [-1, 1]) b.box(x + k, y, z, 0.8, 0.5, 0.8, rgb(0x78716c), GROUND.stone);
    },
    gazebo(x, y, z) {
      for (const dx of [-1, 1]) for (const dz of [-1, 1]) b.box(x + dx, y, z + dz, 0.16, 2, 0.16, rgb(0xf8fafc));
      b.cone(x, y + 2, z, 1.9, 1, 6, col(0x0d9488, 0xbe185d, 0x4338ca), rgb(0xf8fafc));
      b.box(x, y, z, 0.9, 0.6, 0.9, rgb(0x92400e), GROUND.wood);
    },
    bikes(x, y, z) {
      for (let k = -1; k <= 1; k++) {
        const c = col(0xef4444, 0x22c55e, 0x3b82f6, 0xf59e0b);
        for (const s of [-0.45, 0.45]) b.box(x + k * 0.8, y, z + s, 0.08, 0.6, 0.55, rgb(0x111827));
        b.box(x + k * 0.8, y + 0.45, z, 0.1, 0.14, 1, c);
      }
      b.box(x, y, z - 0.9, 2.6, 0.9, 0.1, rgb(0x94a3b8));
    },
    power(x, y, z) {
      b.box(x, y, z, 1.8, 1.3, 1.2, rgb(0x9ca3af));
      b.box(x, y + 0.4, z + 0.62, 0.5, 0.5, 0.04, rgb(0xfacc15), LIT);
      for (const k of [-0.6, 0, 0.6]) b.box(x + k, y + 1.3, z, 0.16, 0.6, 0.16, rgb(0x475569));
    },
  };

  /** «мешок» типов: пока не выпадут все, повторов нет */
  const bags = new Map<string, Kind[]>();
  const draw = (zone: Zone) => {
    let bag = bags.get(zone);
    if (!bag?.length) bags.set(zone, (bag = [...MIX[zone]!].sort(() => rand() - 0.5)));
    return bag.pop()!;
  };

  /** второй проход: всё, что не заняли дома, получает мелкие постройки и деревья */
  function gaps(zone: Zone, x0: number, x1: number, z0: number, z1: number) {
    const list = SMALL[zone];
    if (!list) return;
    for (let z = z0 + 0.2; z < z1 - 2.8; z += 1.7)
      for (let x = x0 + 0.2; x < x1 - 3; x += 1.7) {
        const f = { x0: x, x1: x + 3, z0: z, z1: z + 2.8 };
        if (!c.free(f, 0.35)) continue;
        const cx = x + 1.5;
        const cz = z + 1.4;
        const y = c.ground(cx, cz) + 0.1;
        if (Math.abs(c.ground(f.x0, f.z0) - c.ground(f.x1, f.z1)) > 0.25) continue;
        if (rand() < (zone === "suburb" ? 0.35 : 0.14)) c.tree(cx, cz);
        else {
          small[pick(list)](cx, y, cz);
          c.world.box(f.x0 + 0.3, f.x1 - 0.3, f.z0 + 0.4, f.z1 - 0.4);
        }
      }
  }

  /** заполнить свободные места внутри прямоугольника квартала */
  function infill(zone: Zone, x0: number, x1: number, z0: number, z1: number) {
    const mix = MIX[zone];
    if (!mix || x1 - x0 < 6 || z1 - z0 < 6) return;
    for (let z = z0 + 0.4; z < z1 - 4; z += 2.2)
      for (let x = x0 + 0.4; x < x1 - 4; x += 2.2) {
        const w = 4 + rand() * 3.4;
        const d = 4 + rand() * 2.6;
        const f = { x0: x, x1: x + w, z0: z, z1: z + d };
        if (f.x1 > x1 || f.z1 > z1 + 0.4 || !c.free(f, 0.5)) continue;
        // немного воздуха для деревьев и скамеек
        if (rand() < 0.07) {
          c.tree(x + w / 2, z + d / 2);
          continue;
        }
        const kind = draw(zone);
        const cx = x + w / 2;
        const cz = z + d / 2;
        const y = Math.max(c.ground(f.x0, f.z0), c.ground(f.x1, f.z1), c.ground(f.x1, f.z0), c.ground(f.x0, f.z1)) + 0.1;
        const low = Math.min(c.ground(f.x0, f.z0), c.ground(f.x1, f.z1), c.ground(f.x1, f.z0), c.ground(f.x0, f.z1));
        if (y - low > 0.3) b.box(cx, low - 0.2, cz, w, y - low + 0.2, d, rgb(0xb8b2a6), GROUND.stone);
        build[kind](cx, y, cz, w - 0.3, d - 0.3);
        const open = kind === "parking" || kind === "green";
        c.world.box(f.x0 + 0.3, f.x1 - 0.3, f.z0 + 0.3, f.z1 - 0.3);
        if (!open) c.footprints.push({ ...f, tone: ["tower", "deco", "twin", "rotunda", "panel"].includes(kind) ? 1 : 0 });
        x += w - 1.4;
      }
    gaps(zone, x0, x1, z0, z1);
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
