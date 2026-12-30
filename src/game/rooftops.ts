// Крыши: квартал с плоскими крышами, трамплины-катапульты между ними и звёзды наверху.
// Прыжок рассчитывается по точке приземления, поэтому долететь можно всегда.
import * as THREE from "three";
import { GROUND, NO_TEX } from "./assets";
import { rgb, type Builder, type RGB } from "./builder";
import type { World } from "./collision";
import { signBoard } from "./decor";
import { height, type V2 } from "./map";
import { project, type Spot } from "./nav";

export const ROOF_Y = 9;
/** светящиеся в темноте окна */
const LIT = NO_TEX + 64;

export interface Roof {
  id: "A" | "B" | "C" | "D";
  name: string;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export const ROOFS: Roof[] = [
  { id: "A", name: "Крыша «Вертодром»", x0: 9, x1: 47, z0: -171, z1: -133 },
  { id: "B", name: "Крыша «Сад»", x0: 65, x1: 119, z0: -171, z1: -133 },
  { id: "C", name: "Крыша «Бассейн»", x0: 65, x1: 119, z0: -115, z1: -77 },
  { id: "D", name: "Крыша «Антенны»", x0: -55, x1: -9, z0: -115, z1: -77 },
];

/** кварталы сетки, занятые крышами — обычная застройка их пропускает */
export const isRoofCell = (i: number, j: number) => (i === 4 && j === 0) || (i === 5 && (j === 0 || j === 1)) || (i === 3 && j === 1);
/** двор с главным трамплином */
export const LAUNCH_LOT = { x0: 8.6, x1: 24.6, z0: -115.4, z1: -76.6 };

interface Pad {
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
  // спуски на улицу
  { from: "B", x: 114, z: -166, to: { x: 92, z: -180 }, roof: null },
  { from: "D", x: -50, z: -81, to: { x: -36, z: -68 }, roof: null },
];

export const ROOF_SPOT: Spot = (() => {
  const pr = project({ x: 17, z: -68 });
  return { x: 17, z: -68, edge: pr.edge, s: pr.s, side: 1, name: "Трамплин на крыши" };
})();

/** препятствия на крышах: круги [x, z, r] */
const BLOCKS: Record<Roof["id"], [number, number, number][]> = { A: [], B: [], C: [], D: [] };

export function buildRoofBlocks(
  b: Builder,
  world: World,
  footprints: { x0: number; x1: number; z0: number; z1: number; tone: number }[],
) {
  const walls: Record<Roof["id"], number> = { A: 0x8d5f4c, B: 0x52667f, C: 0xc9b79c, D: 0x5d5873 };
  const floors: Record<Roof["id"], number> = { A: 0x6b7280, B: 0x7c8a6a, C: 0xbfa98a, D: 0x565b68 };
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
    for (const z of [r.z0 + 0.2, r.z1 - 0.2]) b.box(cx, Y - 0.12, z, w, 0.55, 0.4, rim);
    for (const x of [r.x0 + 0.2, r.x1 - 0.2]) b.box(x, Y - 0.12, cz, 0.4, 0.55, d, rim);
    world.box(r.x0, r.x1, r.z0, r.z1);
    footprints.push({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, tone: 1 });
  }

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
        const z = -108 + j * 4.4;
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
  t: number;
  T: number;
  from: V2 & { y: number };
  to: V2 & { y: number };
  peak: number;
  roof: Roof | null;
}
interface Star {
  m: THREE.Mesh;
  x: number;
  z: number;
  roof: Roof["id"];
  wait: number;
}

export class Rooftops {
  roof: Roof | null = null;
  flight: Flight | null = null;
  /** всего собрано за запуск — для челленджа */
  collected = 0;
  private group = new THREE.Group();
  private stars: Star[] = [];
  private pads: THREE.Group[] = [];
  private cooldown = 0;
  private t = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    const arrowGeo = new THREE.ConeGeometry(0.8, 1.8, 4).rotateX(Math.PI / 2);
    for (const p of PADS) {
      const g = new THREE.Group();
      const color = p.roof ? 0x22d3ee : 0xf43f5e;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(3, 3.4, 0.35, 8), new THREE.MeshLambertMaterial({ color: 0x1f2937 }));
      const glow = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.22, 8, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color }));
      glow.position.y = 0.25;
      const arrows = new THREE.Group();
      for (let k = -1; k <= 1; k++) {
        const a = new THREE.Mesh(arrowGeo, new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
        a.position.set(0, 0.7, k * 1.5);
        a.scale.y = 0.3;
        arrows.add(a);
      }
      arrows.rotation.y = Math.atan2(p.to.x - p.x, p.to.z - p.z);
      g.add(base, glow, arrows);
      g.position.set(p.x, (p.from ? ROOF_Y : height(p.x, p.z)) + 0.15, p.z);
      this.group.add(g);
      this.pads.push(g);
    }
    const sign = signBoard("НА КРЫШИ ↑", "#0e7490", "въезжайте на круг", 6);
    sign.position.set(11.5, 0.1, -92);
    sign.rotation.y = Math.PI / 4;
    this.group.add(sign);

    const starGeo = new THREE.OctahedronGeometry(0.75);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffd23b });
    const spots: Record<Roof["id"], [number, number][]> = {
      A: [[20, -150], [30, -143], [36, -158], [20, -164], [32, -136]],
      B: [[76, -152], [88, -147], [100, -160], [108, -150], [88, -159]],
      C: [[75, -90], [88, -96], [100, -88], [105, -112], [74, -110]],
      D: [[-44, -94], [-34, -94], [-24, -92], [-20, -104], [-42, -81]],
    };
    for (const id of Object.keys(spots) as Roof["id"][])
      for (const [x, z] of spots[id]) {
        const m = new THREE.Mesh(starGeo, starMat);
        m.position.set(x, ROOF_Y + 1.3, z);
        this.group.add(m);
        this.stars.push({ m, x, z, roof: id, wait: 0 });
      }
  }

  /** высота, на которой сейчас машина, или null — если она на земле */
  get y(): number | null {
    const f = this.flight;
    if (f) {
      const s = f.t / f.T;
      return f.from.y + (f.to.y - f.from.y) * s + f.peak * 4 * s * (1 - s);
    }
    return this.roof ? ROOF_Y : null;
  }

  get slope() {
    const f = this.flight;
    if (!f) return 0;
    return Math.atan2(f.to.y - f.from.y + f.peak * 4 * (1 - 2 * (f.t / f.T)), Math.hypot(f.to.x - f.from.x, f.to.z - f.from.z) || 1) * 0.7;
  }

  reset() {
    this.roof = null;
    this.flight = null;
    this.cooldown = 0;
  }

  /** заехали на площадку — запускаем; возвращает true в момент старта */
  tryLaunch(x: number, z: number, speed: number) {
    if (this.flight || this.cooldown > 0 || Math.abs(speed) < 2.5) return false;
    const pad = PADS.find((p) => p.from === (this.roof?.id ?? null) && Math.hypot(p.x - x, p.z - z) < 3.4);
    if (!pad) return false;
    const d = Math.hypot(pad.to.x - x, pad.to.z - z);
    const roof = ROOFS.find((r) => r.id === pad.roof) ?? null;
    this.flight = {
      t: 0,
      T: Math.max(1.3, Math.min(3, d / 38)),
      from: { x, z, y: this.roof ? ROOF_Y : height(x, z) },
      to: { ...pad.to, y: roof ? ROOF_Y : height(pad.to.x, pad.to.z) },
      peak: 6 + d * 0.07,
      roof,
    };
    this.roof = null;
    return true;
  }

  /** полёт по дуге; возвращает крышу (или "street") в момент приземления */
  fly(dt: number, pl: { x: number; z: number; h: number; vx: number; vz: number; speed: number }): Roof | "street" | null {
    const f = this.flight!;
    f.t = Math.min(f.T, f.t + dt);
    const s = f.t / f.T;
    const dx = f.to.x - f.from.x;
    const dz = f.to.z - f.from.z;
    pl.x = f.from.x + dx * s;
    pl.z = f.from.z + dz * s;
    pl.h = Math.atan2(dx, dz);
    pl.speed = 8;
    pl.vx = Math.sin(pl.h) * 8;
    pl.vz = Math.cos(pl.h) * 8;
    if (s < 1) return null;
    this.roof = f.roof;
    this.flight = null;
    this.cooldown = 1.2;
    // на улице выравниваемся вдоль дороги
    if (!this.roof) pl.h = Math.PI / 2;
    if (!this.roof) {
      pl.vx = 6;
      pl.vz = 0;
    }
    return this.roof ?? "street";
  }

  /** парапет и надстройки; возвращает скорость удара */
  clamp(pl: { x: number; z: number; vx: number; vz: number }) {
    const r = this.roof;
    if (!r) return 0;
    let hit = 0;
    const m = 1.7;
    if (pl.x < r.x0 + m || pl.x > r.x1 - m) {
      pl.x = Math.max(r.x0 + m, Math.min(r.x1 - m, pl.x));
      hit = Math.abs(pl.vx);
      pl.vx *= -0.3;
    }
    if (pl.z < r.z0 + m || pl.z > r.z1 - m) {
      pl.z = Math.max(r.z0 + m, Math.min(r.z1 - m, pl.z));
      hit = Math.max(hit, Math.abs(pl.vz));
      pl.vz *= -0.3;
    }
    for (const [x, z, rad] of BLOCKS[r.id]) {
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
    return hit;
  }

  /** анимация и сбор звёзд; возвращает число подобранных */
  update(dt: number, x: number, z: number) {
    this.t += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.pads.forEach((p, i) => {
      p.children[1].scale.setScalar(1 + Math.sin(this.t * 4 + i) * 0.08);
      p.children[2].children.forEach((a, k) => (a.position.y = 0.6 + Math.max(0, Math.sin(this.t * 6 - k)) * 0.5));
    });
    let got = 0;
    for (const s of this.stars) {
      s.m.rotation.y = this.t * 2;
      s.m.position.y = ROOF_Y + 1.3 + Math.sin(this.t * 3 + s.x) * 0.25;
      if (s.wait > 0) {
        s.wait -= dt;
        s.m.visible = s.wait <= 0;
        continue;
      }
      if (this.roof?.id === s.roof && Math.hypot(s.x - x, s.z - z) < 2.6) {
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
