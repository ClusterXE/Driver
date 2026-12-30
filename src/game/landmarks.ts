// Достопримечательности: колесо обозрения, цирк, мельница, стадион, кран, часовая башня, щиты и дирижабль.
import * as THREE from "three";
import type { World } from "./collision";
import { Z } from "./map";

export const FERRIS = { x: 36, z: 153 };
export const PITCH = { x: -204, z: 148 };

interface Ctx {
  extra: THREE.Group;
  world: World;
  footprints: { x0: number; x1: number; z0: number; z1: number; tone: number }[];
  ground: (x: number, z: number) => number;
  free: (f: { x0: number; x1: number; z0: number; z1: number }, pad?: number) => boolean;
}

const mats = new Map<number, THREE.MeshLambertMaterial>();
const lam = (c: number) => mats.get(c) ?? mats.set(c, new THREE.MeshLambertMaterial({ color: c })).get(c)!;

function add(g: THREE.Object3D, geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(geo, lam(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  g.add(m);
  return m;
}
const box = (g: THREE.Object3D, c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number) =>
  add(g, new THREE.BoxGeometry(sx, sy, sz), c, x, y, z);

/** Текстовое полотно для рекламы и баннеров */
function sign(text: string, sub: string, bg: string, w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.textAlign = "center";
  g.fillStyle = "#fff";
  g.font = `800 ${c.height * 0.36}px system-ui, sans-serif`;
  g.fillText(text, 256, c.height * 0.5, 480);
  g.font = `500 ${c.height * 0.18}px system-ui, sans-serif`;
  g.fillText(sub, 256, c.height * 0.8, 480);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
}

export function buildLandmarks({ extra, world, footprints, ground, free }: Ctx) {
  const updates: ((t: number, dt: number) => void)[] = [];
  const place = (x: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, ground(x, z) + 0.1, z);
    extra.add(g);
    return g;
  };
  const reserve = (x: number, z: number, hx: number, hz: number, tone = 1) => {
    world.box(x - hx, x + hx, z - hz, z + hz);
    footprints.push({ x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz, tone });
  };

  // колесо обозрения
  {
    const g = place(FERRIS.x, FERRIS.z);
    const R = 8;
    for (const s of [-1, 1])
      for (const k of [-1, 1]) box(g, 0xe2e8f0, k * 2.4, 4.6, s * 1.4, 0.4, 10.4, 0.4).rotation.z = k * 0.48;
    const wheel = new THREE.Group();
    wheel.position.y = 9.6;
    g.add(wheel);
    for (const s of [-0.8, 0.8]) add(wheel, new THREE.TorusGeometry(R, 0.18, 6, 48), 0xf43f5e, 0, 0, s);
    for (let k = 0; k < 6; k++) box(wheel, 0xe2e8f0, 0, 0, 0, R * 2, 0.16, 0.16).rotation.z = (k * Math.PI) / 6;
    const cabins = Array.from({ length: 12 }, (_, k) => box(wheel, [0xfacc15, 0x38bdf8, 0x4ade80, 0xfb923c][k % 4], 0, 0, 0, 1.4, 1.3, 1.6));
    updates.push((t) => {
      wheel.rotation.z = t * 0.14;
      cabins.forEach((c, k) => {
        const a = (k / 12) * Math.PI * 2;
        c.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
        c.rotation.z = -wheel.rotation.z;
      });
    });
    reserve(FERRIS.x, FERRIS.z, 5.5, 2);
  }
  // цирк-шапито
  {
    const x = -148;
    const z = 148;
    const g = place(x, z);
    for (let k = 0; k < 16; k++) {
      const c = k % 2 ? 0xffffff : 0xdc2626;
      add(g, new THREE.CylinderGeometry(7, 7, 3.6, 2, 1, true, (k * Math.PI) / 8, Math.PI / 8), c, 0, 1.8, 0);
      add(g, new THREE.ConeGeometry(7.6, 4.6, 2, 1, true, (k * Math.PI) / 8, Math.PI / 8), c, 0, 5.9, 0);
    }
    box(g, 0x7c2d12, 0, 1.2, 6.95, 2.4, 2.4, 0.3);
    box(g, 0xfacc15, 0, 9, 0, 0.2, 2, 0.2);
    box(g, 0x2563eb, 0.8, 9.6, 0, 1.4, 0.8, 0.1);
    reserve(x, z, 6.5, 6.5);
  }
  // ветряная мельница на холме
  {
    const x = -188;
    const z = -164;
    const g = place(x, z);
    add(g, new THREE.CylinderGeometry(2, 3, 9, 8), 0xf1e9da, 0, 4.5, 0);
    add(g, new THREE.ConeGeometry(2.6, 2.4, 8), 0x9a3412, 0, 10.2, 0);
    const rotor = new THREE.Group();
    rotor.position.set(0, 8.5, 2.8);
    g.add(rotor);
    for (let k = 0; k < 4; k++) {
      const blade = new THREE.Group();
      blade.rotation.z = (k * Math.PI) / 2;
      box(blade, 0x78350f, 0, 3, 0, 0.2, 6, 0.15);
      box(blade, 0xfef3c7, 0.6, 3.6, 0, 1.1, 4.4, 0.08);
      rotor.add(blade);
    }
    updates.push((t) => (rotor.rotation.z = t * 0.9));
    reserve(x, z, 3, 3);
  }
  // дворовый стадион
  {
    const g = place(PITCH.x, PITCH.z);
    box(g, 0x2f9e55, 0, 0.04, 0, 28, 0.08, 18);
    for (const [px, pz, sx, sz] of [[0, -8.5, 26, 0.2], [0, 8.5, 26, 0.2], [-13, 0, 0.2, 17], [13, 0, 0.2, 17], [0, 0, 0.2, 17]]) box(g, 0xffffff, px, 0.1, pz, sx, 0.02, sz);
    for (const s of [-13, 13]) {
      for (const k of [-2.5, 2.5]) box(g, 0xffffff, s, 1.1, k, 0.2, 2.2, 0.2);
      box(g, 0xffffff, s, 2.2, 0, 0.2, 0.2, 5.2);
    }
    for (let k = 0; k < 3; k++) box(g, 0x94a3b8, 0, 0.3 + k * 0.45, -10.5 - k * 0.9, 20, 0.5, 0.9);
    const ball = add(g, new THREE.IcosahedronGeometry(0.4, 1), 0xffffff, 0, 0.5, 0);
    updates.push((t) => ball.position.set(Math.sin(t * 0.9) * 9, 0.5 + Math.abs(Math.sin(t * 3.1)) * 1.2, Math.sin(t * 1.4) * 6));
    footprints.push({ x0: PITCH.x - 14, x1: PITCH.x + 14, z0: PITCH.z - 9, z1: PITCH.z + 9, tone: 0 });
    // стойки ворот и трибуна — препятствия, поле свободно от домов
    world.box(PITCH.x - 14, PITCH.x + 14, PITCH.z - 13, PITCH.z + 9);
  }
  // стройка с башенным краном
  {
    const x = 158;
    const z = 28;
    const g = place(x, z);
    for (let floor = 0; floor < 3; floor++) {
      box(g, 0xa8a29e, -3, 3 + floor * 3, 0, 9, 0.35, 9);
      for (const a of [-7, 1]) for (const c of [-4, 4]) box(g, 0x78716c, a, 1.5 + floor * 3, c, 0.45, 3, 0.45);
    }
    box(g, 0xeab308, 6, 11, 0, 0.9, 22, 0.9);
    const jib = new THREE.Group();
    jib.position.set(6, 22, 0);
    g.add(jib);
    box(jib, 0xeab308, -7, 0, 0, 20, 0.55, 0.55);
    box(jib, 0x57534e, 4.5, -0.4, 0, 2.4, 1.4, 1.4);
    const rope = box(jib, 0x1f2937, -12, -4, 0, 0.08, 8, 0.08);
    const load = box(jib, 0xc2410c, -12, -8.5, 0, 2.6, 1, 1.6);
    updates.push((t) => {
      jib.rotation.y = Math.sin(t * 0.12) * 1.4;
      const l = 8 + Math.sin(t * 0.5) * 3;
      rope.scale.y = l / 8;
      rope.position.y = -l / 2;
      load.position.y = -l - 0.5;
    });
    reserve(x, z, 8, 5.5);
  }
  // часовая башня
  {
    const x = -32;
    const z = -96;
    const g = place(x, z);
    box(g, 0xb45309, 0, 8, 0, 4.6, 16, 4.6);
    box(g, 0xfef3c7, 0, 16.6, 0, 5.2, 1.2, 5.2);
    add(g, new THREE.ConeGeometry(3.8, 5, 4), 0x0f766e, 0, 19.7, 0).rotation.y = Math.PI / 4;
    for (const [px, pz, ry] of [[0, 2.35, 0], [2.35, 0, Math.PI / 2]]) {
      const face = add(g, new THREE.CircleGeometry(1.6, 20), 0xffffff, px, 13.5, pz);
      face.rotation.y = ry;
      const hand = new THREE.Group();
      hand.position.set(px * 1.02, 13.5, pz * 1.02);
      hand.rotation.y = ry;
      box(hand, 0x111827, 0, 0.6, 0, 0.18, 1.3, 0.05);
      g.add(hand);
      updates.push((t) => (hand.rotation.z = -t * 0.3));
    }
    reserve(x, z, 2.6, 2.6);
  }
  // рекламные щиты у тротуаров
  const ads: [number, number, string, string, string][] = [
    [-150, Z[3] - 11, "ШАУРМА 24/7", "у вокзала · спросите Ашота", "#c2410c"],
    [-20, Z[1] - 11, "КОТОКАФЕ", "мурчим с 9 до 21", "#be185d"],
    [150, Z[4] - 11, "DRIVER TAXI", "доедем даже в снег", "#b45309"],
    [30, Z[2] - 11, "ЦИРК ПРИЕХАЛ!", "каждый вечер на Западной", "#6d28d9"],
    [-40, Z[6] - 11, "СПИМ СПОКОЙНО", "матрасы «Тишина»", "#1d4ed8"],
    [-205, Z[5] - 11, "ЗДЕСЬ МОГЛА БЫТЬ", "ваша реклама", "#0f766e"],
    [152, Z[1] - 11, "ПОНЧИКИ", "три по цене четырёх", "#db2777"],
  ];
  for (const [x, z, text, subText, bg] of ads) {
    if (!free({ x0: x - 4, x1: x + 4, z0: z - 0.5, z1: z + 0.5 }, 0)) continue;
    const g = place(x, z);
    for (const s of [-3, 3]) box(g, 0x475569, s, 2, -0.15, 0.3, 4, 0.3);
    box(g, 0x1e293b, 0, 5.3, -0.12, 8.3, 3.5, 0.2);
    const m = sign(text, subText, bg, 8, 3.2);
    m.position.set(0, 5.3, 0);
    g.add(m);
    world.box(x - 3.2, x + 3.2, z - 0.4, z + 0.2);
  }
  // дирижабль с баннером
  {
    const g = new THREE.Group();
    add(g, new THREE.SphereGeometry(3, 16, 10), 0xf8fafc, 0, 0, 0).scale.set(2.6, 1, 1);
    for (const [y, z] of [[2.4, 0], [-2.4, 0], [0, 2.4], [0, -2.4]]) box(g, 0xf59e0b, -7, y * 0.8, z * 0.8, 2.2, y ? 2 : 0.25, z ? 2 : 0.25);
    box(g, 0x334155, 0, -3.3, 0, 2.6, 1, 1.2);
    const banner = sign("DRIVER.", "такси твоего города", "#d97706", 9, 2.6);
    banner.position.set(0, 0, 3.06);
    g.add(banner);
    g.traverse((o) => (o.castShadow = false));
    extra.add(g);
    updates.push((t) => g.position.set(((t * 3 + 200) % 560) - 300, 36 + Math.sin(t * 0.3), 40));
  }

  return (t: number, dt: number) => updates.forEach((u) => u(t, dt));
}
