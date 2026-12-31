// Гонки: ночные стрит-заезды с неоновым городом, ралли за городом и гонка с самолётом.
// Отсюда же уважение улиц, уровень гонщика, связи и тюнинг специальных мастерских.
import * as THREE from "three";
import { buildCar, cityMaterial, type CarMesh } from "./assets";
import { applyLook } from "./cosmetics";
import type { Game } from "./engine";
import type { Mood } from "./environment";
import { addKarma } from "./karma";
import { EDGES, NODES, height, type V2 } from "./map";
import { project } from "./nav";
import { Path } from "./traffic";
import type { Spot } from "./nav";

export type RaceKind = "street" | "rally" | "plane";

export interface RaceDef {
  id: string;
  kind: RaceKind;
  title: string;
  note: string;
  way: [number, number][];
  speed: number;
  prize: number;
}

export const RACES: RaceDef[] = [
  { id: "neon", kind: "street", title: "Неоновое кольцо", note: "центр, только ночью", way: [[-64, 0], [56, 0], [128, 0], [128, 120], [56, 120], [-64, 56], [-64, 0]], speed: 17.5, prize: 2500 },
  { id: "tokyo", kind: "street", title: "Токийский экспресс", note: "длинный спринт, только ночью", way: [[-176, -124], [0, -124], [128, -124], [128, 56], [0, 56], [-176, 56]], speed: 18.5, prize: 4000 },
  { id: "forest", kind: "rally", title: "Ралли «Лесной кордон»", note: "грунт, круглые сутки", way: [[420, 80], [270, 220], [400, 272], [520, 220], [540, 116]], speed: 17, prize: 3200 },
  { id: "mill", kind: "rally", title: "Ралли «Старая гать»", note: "холмы и озёра", way: [[330, -96], [560, -110], [440, -140], [330, -96]], speed: 17.5, prize: 3000 },
  { id: "plane", kind: "plane", title: "Против самолёта", note: "шоссе до аэродрома", way: [[188, 0], [262, 0], [420, 80], [590, 10]], speed: 20.5, prize: 5000 },
];

export const RACE_LEVELS = [0, 60, 150, 280, 450, 660, 920, 1240, 1620, 2060];
export function raceLevel(xp: number) {
  let l = 1;
  while (l < RACE_LEVELS.length && xp >= RACE_LEVELS[l]) l++;
  return { level: l, next: RACE_LEVELS[l] ?? null, prev: RACE_LEVELS[l - 1] };
}
export const isStreetNight = (hour: number) => hour >= 22 || hour < 5;

export interface Tune {
  id: string;
  shop: "city" | "field";
  name: string;
  desc: string;
  level: number;
  price: number;
}
export const TUNES: Tune[] = [
  { id: "smoke_color", shop: "city", name: "Цветные шины", desc: "неоновый дым в дрифте", level: 1, price: 2500 },
  { id: "neon_tokyo", shop: "city", name: "Неон «Токио»", desc: "подсветка днища и порогов", level: 2, price: 5000 },
  { id: "nitro2", shop: "city", name: "Двойной баллон", desc: "запас нитро +50%", level: 2, price: 6000 },
  { id: "turbo", shop: "city", name: "Турбина", desc: "скорость и разгон +12%", level: 3, price: 14000 },
  { id: "race_engine", shop: "city", name: "Гоночный мотор", desc: "разгон ещё +20%", level: 5, price: 30000 },
  { id: "rally_susp", shop: "field", name: "Раллийная подвеска", desc: "бездорожье почти без потерь", level: 2, price: 7000 },
  { id: "gravel", shop: "field", name: "Гравийные шины", desc: "сцепление +18%", level: 3, price: 9000 },
  { id: "cage", shop: "field", name: "Каркас", desc: "повреждения −35%", level: 4, price: 12000 },
];

export const WORKSHOPS: { id: "city" | "field"; name: string; at: [number, number] }[] = [
  { id: "city", name: "Мастерская «Ночной ключ»", at: [-148, 56] },
  { id: "field", name: "Раллийная база «Пыль»", at: [460, 80] },
];

export const CONNECTIONS = [
  { id: "police", name: "Замять розыск", desc: "снимает погоню и внимание полиции", cost: 30 },
  { id: "mechanic", name: "Свой механик", desc: "полный бак и кузов бесплатно", cost: 40 },
  { id: "vip", name: "Блатной заказ", desc: "следующий заказ ×3", cost: 50 },
  { id: "review", name: "Почистить отзывы", desc: "убирает худшую оценку", cost: 60 },
] as const;

/** кратчайший путь по дорогам через опорные точки */
function roadPath(way: [number, number][]): V2[] {
  const nearest = ([x, z]: [number, number]) => NODES.reduce((a, b) => (Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)).id;
  const out: V2[] = [];
  for (let k = 1; k < way.length; k++) {
    const from = nearest(way[k - 1]);
    const to = nearest(way[k]);
    const dist = new Map<number, number>([[from, 0]]);
    const prev = new Map<number, { node: number; edge: number }>();
    const open = new Set([from]);
    while (open.size) {
      let cur = -1;
      for (const n of open) if (cur < 0 || dist.get(n)! < dist.get(cur)!) cur = n;
      open.delete(cur);
      if (cur === to) break;
      for (const id of NODES[cur].edges) {
        const e = EDGES[id];
        if (e.kind !== "street" && e.kind !== "road") continue;
        const next = e.a === cur ? e.b : e.a;
        const d = dist.get(cur)! + e.len;
        if (d < (dist.get(next) ?? Infinity)) {
          dist.set(next, d);
          prev.set(next, { node: cur, edge: id });
          open.add(next);
        }
      }
    }
    const chain: V2[][] = [];
    for (let n = to; n !== from && prev.has(n); n = prev.get(n)!.node) {
      const p = prev.get(n)!;
      const e = EDGES[p.edge];
      chain.unshift(e.a === p.node ? e.pts : [...e.pts].reverse());
    }
    for (const pts of chain) for (const p of pts) if (!out.length || Math.hypot(p.x - out[out.length - 1].x, p.z - out[out.length - 1].z) > 0.6) out.push(p);
  }
  return out;
}

function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  draw(cv.getContext("2d")!);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const checker = () =>
  canvasTexture(64, 48, (g) => {
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 6; j++) {
        g.fillStyle = (i + j) % 2 ? "#111" : "#fff";
        g.fillRect(i * 8, j * 8, 8, 8);
      }
  });

const NEON = ["#ff2bd6", "#26f0ff", "#ffe23b", "#7cff5b", "#b06bff", "#ff5a3b"];
const SIGNS = ["ドリフト王", "夜の街", "速さは愛", "ラーメン", "猫も走る", "止まるな", "タクシー魂", "未来行き", "煙と音", "ねむらない", "勝負", "お疲れ様"];

function neonSign(text: string, color: string, vertical: boolean) {
  const w = vertical ? 96 : 384;
  const h = vertical ? 384 : 112;
  const map = canvasTexture(w, h, (g) => {
    g.fillStyle = "rgba(10,4,24,0.92)";
    g.fillRect(0, 0, w, h);
    g.shadowColor = color;
    g.shadowBlur = 18;
    g.strokeStyle = color;
    g.lineWidth = 6;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const chars = [...text];
    if (vertical) {
      const step = (h - 32) / chars.length;
      g.font = `bold ${Math.min(60, step * 0.85)}px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif`;
      chars.forEach((c, i) => {
        for (let k = 0; k < 2; k++) g.fillText(c, w / 2, 16 + step * (i + 0.5));
      });
    } else {
      g.font = `bold 60px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif`;
      for (let k = 0; k < 2; k++) g.fillText(text, w / 2, h / 2 + 2, w - 36);
    }
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(vertical ? 1.5 : 5, vertical ? 6 : 1.45), new THREE.MeshBasicMaterial({ map, transparent: true, side: THREE.DoubleSide, fog: false }));
}

function planeMesh() {
  const g = new THREE.Group();
  const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
  const add = (sx: number, sy: number, sz: number, x: number, y: number, z: number, c: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), lam(c));
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  add(1.3, 1.3, 5.6, 0, 0, 0, 0xe03c31);
  add(1.1, 1.1, 1, 0, 0, 3.2, 0xf4f1e8);
  add(9.6, 0.18, 1.5, 0, 0.35, 0.8, 0xf4f1e8);
  add(3.4, 0.14, 0.9, 0, 0.2, -2.5, 0xf4f1e8);
  add(0.14, 1.5, 0.9, 0, 0.9, -2.5, 0xe03c31);
  add(0.9, 0.55, 1.1, 0, 0.85, 0.5, 0x6fd0ff);
  for (const s of [-1, 1]) add(0.25, 0.55, 0.55, s * 0.9, -0.95, 1.2, 0x222222);
  const prop = add(2.6, 0.22, 0.08, 0, 0, 3.8, 0x333333);
  return { group: g, prop };
}

interface Rival {
  mesh: CarMesh;
  d: number;
  speed: number;
  base: number;
  lane: number;
  done: boolean;
}

export interface RaceState {
  def: RaceDef;
  path: Path;
  countdown: number;
  t: number;
  next: number;
  marks: { x: number; z: number; d: number }[];
  rivals: Rival[];
  place: number;
  beaten: number;
  planeD: number;
  note: string;
  offTrack: number;
}

export interface RaceResult {
  title: string;
  place: number;
  total: number;
  money: number;
  respect: number;
  xp: number;
  time: number;
  levelUp: number | null;
}

export class Races {
  active: RaceState | null = null;
  near: RaceDef | null = null;
  shop: "city" | "field" | null = null;
  workshopOpen: "city" | "field" | null = null;
  result: RaceResult | null = null;
  mood: Mood | null = null;

  private game: Game;
  private decor = new THREE.Group();
  private markers = new THREE.Group();
  private startMarks = new Map<string, THREE.Group>();
  private starter = new THREE.Group();
  private arms: THREE.Group[] = [];
  private arrows: THREE.InstancedMesh;
  private gate = new THREE.Group();
  private plane = planeMesh();
  private signs: THREE.Mesh[] = [];
  private resultT = 0;
  private party = 0;
  private partyAt: { x: number; y: number; z: number; dx: number; dz: number } = { x: 0, y: 0, z: 0, dx: 1, dz: 0 };
  private sparks: THREE.Points;
  private sparkV = new Float32Array(900 * 3);
  private sparkL = new Float32Array(900);
  private sparkN = 0;
  private lamps = [new THREE.PointLight(0xff2bd6, 0, 30), new THREE.PointLight(0x26f0ff, 0, 30)];
  private dummy = new THREE.Object3D();
  private paths = new Map<string, Path>();

  constructor(game: Game) {
    this.game = game;
    const scene = game.scene;

    const chevron = new THREE.BufferGeometry();
    chevron.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 1, 1.1, 0, -0.1, 1.1, 0, -0.8, 0, 0, 1, 1.1, 0, -0.8, 0, 0, 0.3, 0, 0, 1, 0, 0, 0.3, -1.1, 0, -0.8, 0, 0, 1, -1.1, 0, -0.8, -1.1, 0, -0.1], 3));
    this.arrows = new THREE.InstancedMesh(chevron, new THREE.MeshBasicMaterial({ color: 0x26f0ff, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }), 12);
    this.arrows.frustumCulled = false;
    this.arrows.visible = false;

    const gateMat = new THREE.MeshBasicMaterial({ color: 0xffe23b, transparent: true, opacity: 0.85 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.6, 0.18, 6, 32).rotateX(Math.PI / 2), gateMat);
    ring.position.y = 0.4;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 16, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe23b, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
    beam.position.y = 8;
    this.gate.add(ring, beam);
    this.gate.visible = false;

    this.buildStarter();
    const pts = new THREE.BufferGeometry();
    pts.setAttribute("position", new THREE.BufferAttribute(new Float32Array(900 * 3).fill(-99), 3));
    pts.setAttribute("color", new THREE.BufferAttribute(new Float32Array(900 * 3), 3));
    this.sparks = new THREE.Points(pts, new THREE.PointsMaterial({ size: 4, sizeAttenuation: false, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.sparks.frustumCulled = false;
    this.plane.group.visible = false;
    scene.add(this.decor, this.markers, this.arrows, this.gate, this.starter, this.sparks, this.plane.group, ...this.lamps);

    for (const def of RACES) {
      const g = this.startPad(def.kind === "street" ? 0xff2bd6 : def.kind === "rally" ? 0xffa53b : 0x6fd0ff);
      const p = this.track(def).at(8);
      g.position.set(p.x, height(p.x, p.z) + 0.25, p.z);
      this.startMarks.set(def.id, g);
      this.markers.add(g);
    }
    for (const w of WORKSHOPS) this.buildWorkshop(w);
  }

  // ---------- сцена ----------
  private track(def: RaceDef) {
    let p = this.paths.get(def.id);
    if (!p) this.paths.set(def.id, (p = new Path(roadPath(def.way))));
    return p;
  }

  startSpot(def: RaceDef): Spot {
    const p = this.track(def).at(8);
    const pr = project(p);
    return { edge: pr.edge, s: pr.s, side: 1, x: p.x, z: p.z, name: def.title };
  }

  workshopSpot(id: "city" | "field"): Spot {
    const w = WORKSHOPS.find((q) => q.id === id)!;
    const pr = project({ x: w.at[0], z: w.at[1] });
    return { edge: pr.edge, s: pr.s, side: 1, x: w.at[0], z: w.at[1], name: w.name };
  }

  private startPad(color: number) {
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false });
    g.add(new THREE.Mesh(new THREE.TorusGeometry(3, 0.14, 6, 32).rotateX(Math.PI / 2), mat));
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.3), new THREE.MeshBasicMaterial({ map: checker(), side: THREE.DoubleSide }));
    flag.position.set(0.9, 5, 0);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 5.6, 6), mat);
    pole.position.y = 2.8;
    const holder = new THREE.Group();
    holder.add(flag, pole);
    holder.position.set(4.4, 0, -4.4);
    holder.rotation.y = Math.PI / 4;
    g.add(holder);
    return g;
  }

  private buildWorkshop(w: (typeof WORKSHOPS)[number]) {
    const pr = project({ x: w.at[0], z: w.at[1] });
    const g = new THREE.Group();
    const off = 8.6;
    const x = w.at[0] - pr.dz * off;
    const z = w.at[1] + pr.dx * off;
    const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
    const body = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3, 3.2), lam(w.id === "city" ? 0x1d1a33 : 0x7a5434));
    body.position.y = 1.5;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.3, 3.6), lam(w.id === "city" ? 0xff2bd6 : 0xc98b3b));
    roof.position.y = 3.16;
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.8, 2.2, 0.1), lam(0x9aa3ad));
    door.position.set(0, 1.1, 1.66);
    const sign = neonSign(w.id === "city" ? "夜の鍵 · ТЮНИНГ" : "РАЛЛИ-БАЗА", w.id === "city" ? "#26f0ff" : "#ffa53b", false);
    sign.position.set(0, 4, 0);
    sign.rotation.y = Math.PI / 4 - Math.atan2(pr.dx, pr.dz) + Math.PI / 2;
    g.add(body, roof, door, sign);
    g.position.set(x, height(x, z), z);
    g.rotation.y = Math.atan2(pr.dz, -pr.dx);
    sign.rotation.y = Math.PI / 4 - g.rotation.y;
    g.traverse((o) => (o.castShadow = true));
    this.markers.add(g);
  }

  private buildStarter() {
    const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });
    const box = (sx: number, sy: number, sz: number, c: number, x: number, y: number, parent: THREE.Object3D = this.starter) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), lam(c));
      m.position.set(x, y, 0);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    for (const s of [-0.2, 0.2]) box(0.28, 0.9, 0.3, 0x1b1b2a, s, 0.45);
    box(0.8, 0.9, 0.45, 0xff2bd6, 0, 1.35);
    box(0.48, 0.48, 0.48, 0xf1c7a3, 0, 2.08);
    box(0.54, 0.18, 0.54, 0x26f0ff, 0, 2.38);
    const flag = checker();
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.48, 1.7, 0);
      box(0.18, 0.95, 0.18, 0xf1c7a3, 0, 0.45, arm);
      const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.8, 8, 1), new THREE.MeshBasicMaterial({ map: flag, side: THREE.DoubleSide }));
      cloth.position.set(s * 0.6, 1.35, 0);
      const pole = box(0.07, 1, 0.07, 0xdddddd, 0, 1.25, arm);
      pole.position.y = 1.25;
      arm.add(cloth);
      this.arms.push(arm);
      this.starter.add(arm);
    }
    this.starter.scale.setScalar(1.25);
    this.starter.visible = false;
  }

  private buildDecor(path: Path, kind: RaceKind) {
    this.clearDecor();
    const neon = kind === "street";
    const basic = (c: string | number) => new THREE.MeshBasicMaterial({ color: c, fog: false });
    const mats = NEON.map(basic);
    const pole = new THREE.MeshLambertMaterial({ color: kind === "rally" ? 0x6b4a2f : 0x202028 });
    const strip = new THREE.BoxGeometry(0.16, 0.12, 2.6);
    for (let d = 4, i = 0; d < path.len; d += neon ? 5 : 12, i++) {
      const p = path.at(d);
      const fx = Math.sin(p.h);
      const fz = Math.cos(p.h);
      for (const side of [-1, 1]) {
        const x = p.x + fz * side * 5.4;
        const z = p.z - fx * side * 5.4;
        const y = height(x, z);
        if (neon) {
          const m = new THREE.Mesh(strip, mats[side > 0 ? 0 : 1]);
          m.position.set(x, y + 0.3, z);
          m.rotation.y = p.h;
          this.decor.add(m);
          if (i % 4 === (side > 0 ? 0 : 2)) {
            const color = (i * 3 + (side > 0 ? 1 : 0)) % NEON.length;
            const vertical = i % 8 < 4;
            const sign = neonSign(SIGNS[(i + (side > 0 ? 5 : 0)) % SIGNS.length], NEON[color], vertical);
            const sx = p.x + fz * side * 7.6;
            const sz = p.z - fx * side * 7.6;
            const sy = height(sx, sz) + (vertical ? 5.2 : 4.4);
            sign.position.set(sx, sy, sz);
            sign.rotation.y = Math.PI / 4;
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.2, sy - height(sx, sz) - 0.7, 0.2), pole);
            post.position.set(sx, height(sx, sz) + (sy - height(sx, sz) - 0.7) / 2, sz);
            const pool = new THREE.Mesh(new THREE.CircleGeometry(2.6, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: NEON[color], transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
            pool.position.set(x, y + 0.27, z);
            this.signs.push(sign);
            this.decor.add(sign, post, pool);
          }
        } else {
          const stick = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.5, 0.14), pole);
          stick.position.set(x, y + 0.75, z);
          const flag = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.08), mats[i % 2 ? 2 : 5]);
          flag.position.set(x, y + 1.45, z);
          flag.rotation.y = Math.PI / 4;
          this.decor.add(stick, flag);
        }
      }
    }
    // стартовая и финишная клетка
    for (const d of [11, path.len - 1]) {
      const p = path.at(d);
      const line = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: checker() }));
      line.position.set(p.x, height(p.x, p.z) + 0.24, p.z);
      line.rotation.y = p.h;
      this.decor.add(line);
    }
  }

  private clearDecor() {
    this.decor.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.map?.dispose();
      mat.dispose();
    });
    this.decor.clear();
    this.signs = [];
  }

  // ---------- ход гонки ----------
  blocked(def: RaceDef): string | null {
    const g = this.game;
    if (g.ride) return "Сначала завершите поездку";
    if (g.mission || g.special || g.school || g.challenges.active || g.briefing) return "Сначала завершите задание";
    if (def.kind === "street" && !isStreetNight(g.hour)) return "Стрит-гонки идут с 22:00 до 05:00";
    if (g.save.fuel < 5 || g.save.health < 10) return "Машина не готова: топливо или кузов на нуле";
    return null;
  }

  start(id: string) {
    const g = this.game;
    const def = RACES.find((r) => r.id === id)!;
    const why = this.blocked(def);
    if (why) return g.toast(why, "bad");
    const path = this.track(def);
    const marks: RaceState["marks"] = [];
    for (let d = 34; d < path.len - 8; d += 24) marks.push({ ...path.at(d), d });
    marks.push({ ...path.at(path.len - 1), d: path.len - 1 });
    const level = raceLevel(g.save.raceXp).level;
    const count = def.kind === "plane" ? 0 : def.kind === "rally" ? 2 : 3;
    const models = ["x_sport", "car_sedan", "compact"];
    const looks = [{ paint: "stock", neon: "ne_pink", spoiler: "sp_sport" }, { neon: "ne_cyan", spoiler: "sp_duck" }, { neon: "ne_orange", spoiler: "sp_sport" }];
    const rivals: Rival[] = [];
    for (let i = 0; i < count; i++) {
      const mesh = buildCar(models[i], cityMaterial());
      applyLook(mesh, def.kind === "street" ? looks[i] : { spoiler: "sp_sport", decal: "dc_stripes" });
      g.scene.add(mesh.group);
      rivals.push({ mesh, d: [17, 11, 6][i], speed: 0, base: def.speed * (0.94 + i * 0.045) * (1 + (level - 1) * 0.022), lane: [2.6, -2.6, 2.6][i], done: false });
    }
    this.end();
    this.result = null;
    this.near = null;
    this.buildDecor(path, def.kind);
    this.active = { def, path, countdown: 3.6, t: 0, next: 0, marks, rivals, place: 1, beaten: 0, planeD: 14, note: "", offTrack: 0 };
    g.prepareRace();
    g.incidents.clear();
    g.traffic.setHidden(true);
    const s = path.at(9);
    Object.assign(g.player, { x: s.x, z: s.z, h: s.h, vx: 0, vz: 0, speed: 0 });
    g.audio.raceMusic(true);
    if (def.kind === "street") {
      this.mood = { sky: 0x190833, sun: 0xff6ad5, sunI: 0.75, amb: 0x8a64ff, ambI: 1.75, fog: 0, storm: false, rain: false };
      addKarma(g.save, -1);
    }
    const flag = path.at(17);
    const fx = Math.sin(flag.h);
    const fz = Math.cos(flag.h);
    this.starter.position.set(flag.x + fz * 5.6, height(flag.x, flag.z), flag.z - fx * 5.6);
    this.starter.rotation.y = Math.PI / 4;
    this.starter.visible = true;
    this.plane.group.visible = def.kind === "plane";
    this.arrows.visible = this.gate.visible = true;
    g.toast(`${def.title}: приготовьтесь`, "info");
  }

  abort() {
    if (!this.active) return;
    this.game.toast("Заезд прерван", "info");
    this.end();
  }

  /** убрать всё гоночное и вернуть обычный город */
  private end() {
    const g = this.game;
    this.party = 0;
    this.lamps.forEach((l) => (l.intensity = 0));
    if (!this.active) return;
    for (const r of this.active.rivals) g.scene.remove(r.mesh.group);
    this.active = null;
    this.mood = null;
    g.env.mood = null;
    this.clearDecor();
    this.starter.visible = this.arrows.visible = this.gate.visible = this.plane.group.visible = false;
    g.traffic.setHidden(false);
    g.audio.raceMusic(false);
    g.restoreAfterRace();
  }

  private finish(st: RaceState) {
    const g = this.game;
    const place = st.def.kind === "plane" ? (st.planeD >= st.path.len - 1 ? 2 : 1) : 1 + st.rivals.filter((r) => r.done).length;
    const total = st.def.kind === "plane" ? 2 : st.rivals.length + 1;
    const share = place === 1 ? 1 : place === 2 && st.def.kind !== "plane" ? 0.35 : 0;
    const before = raceLevel(g.save.raceXp).level;
    const respect = place === 1 ? (st.def.kind === "street" ? 35 : 20) : place === 2 ? 10 : 4;
    const xp = place === 1 ? 70 : place === 2 ? 35 : 15;
    const money = Math.round(st.def.prize * share);
    g.save.respect += respect;
    g.save.raceXp += xp;
    g.save.money += money;
    const best = g.save.raceBest[st.def.id];
    if (place === 1 && (!best || st.t < best)) g.save.raceBest = { ...g.save.raceBest, [st.def.id]: Math.round(st.t * 10) / 10 };
    const after = raceLevel(g.save.raceXp).level;
    this.result = { title: st.def.title, place, total, money, respect, xp, time: st.t, levelUp: after > before ? after : null };
    this.resultT = 14;
    // финал: хлопушки и огни у финишной черты
    const p = st.path.at(st.path.len - 3);
    this.partyAt = { x: p.x, y: height(p.x, p.z), z: p.z, dx: Math.cos(p.h), dz: -Math.sin(p.h) };
    this.party = 6;
    g.audio.play("pop");
    g.audio.play(place === 1 ? "level" : "bad");
    for (let i = -2; i <= 2; i++) g.stunts.burst(p.x + this.partyAt.dx * i * 3, this.partyAt.y + 4, p.z + this.partyAt.dz * i * 3, 60);
    const keepParty = this.party;
    this.end();
    this.party = keepParty;
    g.persist();
  }

  private rivalPose(r: Rival, path: Path, dt: number) {
    const p = path.at(r.d);
    const q = path.at(r.d + 2);
    const x = p.x + Math.cos(p.h) * r.lane;
    const z = p.z - Math.sin(p.h) * r.lane;
    r.mesh.group.position.set(x, height(x, z) + 0.05, z);
    const h = Math.atan2(q.x - p.x, q.z - p.z) || p.h;
    const cur = r.mesh.group.rotation.y;
    r.mesh.group.rotation.y = cur + Math.atan2(Math.sin(h - cur), Math.cos(h - cur)) * Math.min(1, dt * 9 || 1);
    for (const w of r.mesh.wheels) w.rotation.x += (r.speed * dt) / 0.33;
  }

  /** насколько крутой поворот впереди */
  private bend(path: Path, d: number, look: number) {
    const a = path.at(d).h;
    const b = path.at(Math.min(path.len - 0.5, d + look)).h;
    return Math.atan2(Math.sin(b - a), Math.cos(b - a));
  }

  update(dt: number) {
    const g = this.game;
    const pl = g.player;
    if (this.result && (this.resultT -= dt) <= 0) this.result = null;

    const st = this.active;
    if (!st) {
      const still = Math.abs(pl.speed) < 1.5;
      this.near = still && !g.ride ? RACES.find((r) => (r.kind !== "street" || isStreetNight(g.hour)) && Math.hypot(this.startSpot(r).x - pl.x, this.startSpot(r).z - pl.z) < 9) ?? null : null;
      this.shop = still ? WORKSHOPS.find((w) => Math.hypot(w.at[0] - pl.x, w.at[1] - pl.z) < 10)?.id ?? null : null;
      return;
    }
    this.near = null;
    this.shop = null;
    const path = st.path;
    if (st.countdown > 0) {
      const before = Math.ceil(st.countdown);
      st.countdown -= dt;
      const s = path.at(9);
      Object.assign(pl, { x: s.x, z: s.z, h: s.h, vx: 0, vz: 0, speed: 0 });
      if (Math.ceil(st.countdown) !== before && before <= 3) g.audio.play(st.countdown <= 0 ? "level" : "msg");
      st.rivals.forEach((r) => this.rivalPose(r, path, 0));
      return;
    }
    st.t += dt;
    g.save.fuel = Math.max(5, g.save.fuel);

    for (const r of st.rivals) {
      if (r.done) continue;
      const corner = Math.abs(this.bend(path, r.d, 14));
      // соперники чуть подтягиваются, если отстали, и не убегают слишком далеко
      const mine = st.next > 0 ? st.marks[st.next - 1].d : 9;
      const rubber = THREE.MathUtils.clamp((mine - r.d) / 250, -0.07, 0.07);
      const want = r.base * (1 + rubber) * (1 - Math.min(0.42, corner * 0.3));
      r.speed += Math.max(-16 * dt, Math.min(7 * dt, want - r.speed));
      r.d += r.speed * dt;
      if (r.d >= path.len - 1) {
        r.done = true;
        r.d = path.len - 1;
      }
      this.rivalPose(r, path, dt);
      const dx = pl.x - r.mesh.group.position.x;
      const dz = pl.z - r.mesh.group.position.z;
      const d = Math.hypot(dx, dz);
      if (!r.done && d < 2.5 && d > 0.01) {
        const push = (2.5 - d) / d;
        pl.x += dx * push;
        pl.z += dz * push;
        pl.vx *= 0.97;
        pl.vz *= 0.97;
      }
    }

    if (st.def.kind === "plane") {
      const speed = st.def.speed * Math.min(1, 0.35 + st.t / 7) * (1 + (raceLevel(g.save.raceXp).level - 1) * 0.015);
      st.planeD = Math.min(path.len - 1, st.planeD + speed * dt);
      const p = path.at(st.planeD);
      const lift = Math.min(1, st.t / 3);
      this.plane.group.position.set(p.x + Math.cos(p.h) * 5, height(p.x, p.z) + 1.5 + lift * 6.5 + Math.sin(st.t * 2) * 0.4, p.z - Math.sin(p.h) * 5);
      this.plane.group.rotation.set(-0.08 * (1 - lift), p.h, THREE.MathUtils.clamp(-this.bend(path, st.planeD, 20) * 0.7, -0.5, 0.5), "YXZ");
      this.plane.prop.rotation.z += dt * 40;
    }

    // контрольные точки (срезать можно не больше двух)
    for (let k = st.next; k < Math.min(st.marks.length, st.next + 3); k++) {
      if (Math.hypot(pl.x - st.marks[k].x, pl.z - st.marks[k].z) > 10) continue;
      st.next = k + 1;
      g.audio.play("msg");
      break;
    }
    if (st.next >= st.marks.length) return this.finish(st);

    const mine = st.next > 0 ? st.marks[st.next - 1].d : 9;
    const ahead = st.def.kind === "plane" ? (st.planeD > mine + 12 ? 1 : 0) : st.rivals.filter((r) => r.d > mine + 12).length;
    st.place = 1 + ahead;

    // штурман: следующий поворот
    st.note = "";
    for (let d = mine; d < Math.min(path.len - 8, mine + 90); d += 6) {
      const turn = this.bend(path, d, 14);
      if (Math.abs(turn) < 0.3) continue;
      const grade = Math.abs(turn) > 1.2 ? 1 : Math.abs(turn) > 0.8 ? 2 : Math.abs(turn) > 0.5 ? 3 : 4;
      st.note = `${turn > 0 ? "Левый" : "Правый"} ${grade} · ${Math.max(0, Math.round((d - mine) / 5) * 5)} м`;
      break;
    }

    if (st.def.kind === "rally" && Math.abs(pl.speed) > 7 && Math.random() < dt * 26) g.smoke.emit(pl.x - Math.sin(pl.h) * 2, g.carY + 0.3, pl.z - Math.cos(pl.h) * 2, 0xc8a878, pl.vx, pl.vz);

    st.offTrack = Math.hypot(pl.x - st.marks[st.next].x, pl.z - st.marks[st.next].z) > 130 ? st.offTrack + dt : 0;
    if (st.offTrack > 6 || st.t > 300) {
      g.toast("Вы покинули трассу", "bad");
      this.end();
    }
  }

  /** всё, что мигает и летает — крутится и вне гонки */
  animate(dt: number, time: number) {
    const g = this.game;
    for (const r of RACES) {
      const m = this.startMarks.get(r.id)!;
      m.visible = !this.active && (r.kind !== "street" || isStreetNight(g.hour));
      m.children[0].scale.setScalar(1 + Math.sin(time * 4) * 0.1);
    }
    const st = this.active;
    if (st) {
      const go = st.countdown <= 0;
      this.arms.forEach((a, i) => {
        const s = i ? 1 : -1;
        const want = go ? -s * 2.1 : -s * (0.35 + Math.sin(time * 9 + i * Math.PI) * 0.45);
        a.rotation.z += (want - a.rotation.z) * Math.min(1, dt * 10);
      });
      if (go && st.t > 6) this.starter.visible = false;
      const mark = st.marks[Math.min(st.next, st.marks.length - 1)];
      this.gate.position.set(mark.x, height(mark.x, mark.z), mark.z);
      this.gate.scale.setScalar(1 + Math.sin(time * 6) * 0.05);
      const from = st.next > 0 ? st.marks[st.next - 1].d : 14;
      for (let i = 0; i < 12; i++) {
        const d = from + 6 + i * 5 + ((time * 6) % 5);
        const p = st.path.at(Math.min(st.path.len - 1, d));
        this.dummy.position.set(p.x, height(p.x, p.z) + 0.3, p.z);
        this.dummy.rotation.set(0, p.h, 0);
        this.dummy.scale.setScalar(d < st.path.len - 1 ? 0.9 : 0.001);
        this.dummy.updateMatrix();
        this.arrows.setMatrixAt(i, this.dummy.matrix);
      }
      this.arrows.instanceMatrix.needsUpdate = true;
      this.signs.forEach((s, i) => ((s.material as THREE.MeshBasicMaterial).opacity = Math.sin(time * 11 + i * 4.7) > 0.93 ? 0.35 : 1));
    }
    this.updateSparks(dt, time);
  }

  private updateSparks(dt: number, time: number) {
    const pos = this.sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
    const col = this.sparks.geometry.getAttribute("color") as THREE.BufferAttribute;
    const a = this.partyAt;
    if (this.party > 0) {
      this.party -= dt;
      const color = new THREE.Color();
      for (let k = 0; k < 16; k++) {
        const i = this.sparkN++ % 900;
        const s = k % 2 ? 1 : -1;
        const row = k % 4 < 2 ? 5.2 : 9;
        pos.setXYZ(i, a.x + a.dx * s * row, a.y + 0.3, a.z + a.dz * s * row);
        this.sparkV.set([(Math.random() - 0.5) * 3, 7 + Math.random() * 6, (Math.random() - 0.5) * 3], i * 3);
        this.sparkL[i] = 1.3;
        color.set(Math.random() < 0.55 ? "#ffd86b" : NEON[k % NEON.length]);
        col.setXYZ(i, color.r, color.g, color.b);
      }
      this.lamps.forEach((l, i) => {
        l.position.set(a.x + a.dx * (i ? 6 : -6), a.y + 3, a.z + a.dz * (i ? 6 : -6));
        l.intensity = this.party > 0 ? 60 + Math.sin(time * 14 + i * 3) * 55 : 0;
      });
      if (Math.random() < dt * 3) this.game.stunts.burst(a.x + (Math.random() - 0.5) * 18, a.y + 8 + Math.random() * 3, a.z + (Math.random() - 0.5) * 18, 40);
    } else this.lamps.forEach((l) => (l.intensity = 0));
    for (let i = 0; i < 900; i++) {
      if (this.sparkL[i] <= 0) continue;
      this.sparkL[i] -= dt;
      this.sparkV[i * 3 + 1] -= 12 * dt;
      pos.setXYZ(i, pos.getX(i) + this.sparkV[i * 3] * dt, this.sparkL[i] > 0 ? pos.getY(i) + this.sparkV[i * 3 + 1] * dt : -99, pos.getZ(i) + this.sparkV[i * 3 + 2] * dt);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  // ---------- связи и мастерские ----------
  connect(id: (typeof CONNECTIONS)[number]["id"]) {
    const g = this.game;
    const s = g.save;
    const c = CONNECTIONS.find((q) => q.id === id)!;
    if (s.respect < c.cost) return g.toast("Не хватает уважения улиц", "bad");
    if (id === "police") {
      if (!g.wanted && g.heat <= 0) return g.toast("Полиция вами не интересуется", "info");
      g.clearWanted();
      addKarma(s, -4);
    } else if (id === "mechanic") {
      if (s.fuel > 99 && s.health > 99) return g.toast("Машина и так в порядке", "info");
      s.fuel = s.health = 100;
    } else if (id === "vip") {
      if (s.vipNext) return g.toast("Блатной заказ уже ждёт", "info");
      s.vipNext = true;
    } else {
      const last = s.ratings.slice(-20);
      const worst = Math.min(...last);
      if (!last.length || worst >= 5) return g.toast("Чистить нечего", "info");
      s.ratings = s.ratings.filter((_, i) => i !== s.ratings.lastIndexOf(worst));
      addKarma(s, -2);
    }
    s.respect -= c.cost;
    g.toast(`По связям: ${c.name.toLowerCase()}`, "good");
    g.persist();
  }

  buyTune(id: string) {
    const g = this.game;
    const t = TUNES.find((q) => q.id === id)!;
    if (g.save.tune.includes(id) || raceLevel(g.save.raceXp).level < t.level) return;
    if (g.save.money < t.price) return g.toast("Недостаточно денег", "bad");
    g.save.money -= t.price;
    g.save.tune = [...g.save.tune, id];
    g.audio.play("cash");
    g.toast(`Установлено: ${t.name}`, "good");
    g.refreshCar();
    g.persist();
  }
}
