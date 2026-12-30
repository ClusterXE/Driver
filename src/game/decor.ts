// Загород, уличный декор, плакаты на стенах и цифровые билборды.
import { ROOFS } from "./rooftops";
import * as THREE from "three";
import { GROUND, NO_TEX, buildCar, cityMaterial } from "./assets";
import { Builder, rgb } from "./builder";
import type { City } from "./city";
import { Crowd, person } from "./crowd";
import { COUNTRY, EDGES, RAIL_X, RIVER, height, isRoad, isWater, pointOn, rng } from "./map";

/** Табличка с текстом на двух столбиках */
export function signBoard(title: string, bg: string, sub = "", w = 4.6) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 160;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 160);
  g.strokeStyle = "#fff";
  g.lineWidth = 8;
  g.strokeRect(8, 8, 496, 144);
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "900 62px system-ui, sans-serif";
  g.fillText(title, 256, sub ? 62 : 82, 470);
  if (sub) {
    g.font = "600 30px system-ui, sans-serif";
    g.fillText(sub, 256, 122, 470);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const group = new THREE.Group();
  const h = (w * 160) / 512;
  const face = new THREE.MeshBasicMaterial({ map: tex });
  for (const ry of [0, Math.PI]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), face);
    m.position.set(0, 3.6, ry ? -0.03 : 0.03);
    m.rotation.y = ry;
    group.add(m);
  }
  const post = new THREE.MeshLambertMaterial({ color: 0x3c434d });
  for (const s of [-w / 2 + 0.3, w / 2 - 0.3]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.2, 0.18), post);
    p.position.set(s, 1.6, 0);
    group.add(p);
  }
  return group;
}

type Painter = (g: CanvasRenderingContext2D, w: number, h: number) => void;

function canvasTex(w: number, h: number, paint: Painter) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  g.textAlign = "center";
  g.textBaseline = "middle";
  paint(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { c, g, tex };
}

const text = (g: CanvasRenderingContext2D, t: string, x: number, y: number, size: number, color: string, max = 240) => {
  g.fillStyle = color;
  g.font = `900 ${size}px system-ui, sans-serif`;
  g.fillText(t, x, y, max);
};

const poster = (bg: string, big: string, title: string, sub: string, fg = "#fff", accent = "#ffd23b"): Painter => (g, w, h) => {
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);
  g.strokeStyle = accent;
  g.lineWidth = 8;
  g.strokeRect(10, 10, w - 20, h - 20);
  text(g, big, w / 2, h * 0.32, 100, accent);
  text(g, title, w / 2, h * 0.67, 46, fg);
  text(g, sub, w / 2, h * 0.84, 24, accent);
};

const POSTERS: Painter[] = [
  poster("#0b2a5b", "TAXI", "МАРСЕЛЬ", "скоро на всех экранах", "#fff", "#ffd23b"),
  poster("#7a1022", "★", "РОЗЫСК", "Дон Витторио · 1 000 000 ₽", "#fff", "#f5e6c8"),
  poster("#14532d", "🍕", "У СЕНСЕЯ", "пицца даже в люк", "#fff", "#fbbf24"),
  poster("#4c1d95", "🎪", "ЦИРК", "только до воскресенья", "#fff", "#f9a8d4"),
  poster("#111827", "🦇", "ГДЕ ОН?", "герой, которого ждём", "#e5e7eb", "#facc15"),
  poster("#b91c1c", "🕷", "DAILY BUGLE", "паук: друг или угроза?", "#fff", "#e2e8f0"),
  poster("#0369a1", "📻", "COZY FM", "88.3 — спокойная волна", "#fff", "#bae6fd"),
  poster("#c2410c", "65", "НЕ ГОНИ", "полиция всё видит", "#fff", "#fff7ed"),
  poster("#065f46", "✈", "ЮЖНЫЙ", "аэропорт за городом", "#fff", "#a7f3d0"),
  poster("#be185d", "♫", "КОНЦЕРТ", "на площади в 19:00", "#fff", "#fde047"),
];

const ADS: [string, string, string, string][] = [
  ["#1e1b4b", "DRIVER", "такси, которое прыгает", "#fbbf24"],
  ["#450a0a", "НИТРО+", "жми Shift", "#fb923c"],
  ["#052e16", "БЕРЁЗОВКА", "свежее молоко за городом", "#bbf7d0"],
  ["#0c4a6e", "TAXI 2", "белый седан снова летит", "#e0f2fe"],
  ["#3b0764", "СУПЕРМАГ", "плащи со скидкой 30%", "#f0abfc"],
  ["#111827", "ДЕТЕКТИВ", "найдём всё, даже носок", "#e5e7eb"],
  ["#7c2d12", "ПИЦЦА 4 ЧЕРЕПАХИ", "доставка в канализацию", "#fed7aa"],
  ["#164e63", "ПОГОДА", "бери зонт :)", "#a5f3fc"],
];

export interface Decor {
  group: THREE.Group;
  animate: (t: number, night: number, focus?: { x: number; z: number }) => void;
}

export function buildDecor(city: City, crowd: Crowd): Decor {
  const group = new THREE.Group();
  const b = new Builder();
  const world = city.world;
  const rand = rng(4242);
  const pick = <T>(a: T[]) => a[Math.floor(rand() * a.length)];
  const anim: ((t: number, night: number) => void)[] = [];
  const H = Math.PI / 2;

  // ---------- плакаты на стенах: ищем настоящую стену лучом ----------
  city.group.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  const posterMats = POSTERS.map((p) => new THREE.MeshLambertMaterial({ map: canvasTex(256, 320, p).tex, emissive: 0x222222 }));
  const posterGeo = new THREE.PlaneGeometry(1.9, 2.4);
  const probe = (x: number, y: number, z: number, dir: THREE.Vector3) => {
    ray.set(new THREE.Vector3(x, y, z), dir);
    ray.far = 5;
    return ray.intersectObject(city.group, true)[0]?.distance ?? 99;
  };
  let placed = 0;
  city.footprints.forEach((f, i) => {
    if (placed >= 46 || f.tone === 2 || i % 3 !== 0 || f.x1 - f.x0 < 4 || f.z1 - f.z0 < 4) return;
    const front = placed % 2 === 0;
    const cx = front ? (f.x0 + f.x1) / 2 : f.x1 + 1.5;
    const cz = front ? f.z1 + 1.5 : (f.z0 + f.z1) / 2;
    const dir = front ? new THREE.Vector3(0, 0, -1) : new THREE.Vector3(-1, 0, 0);
    const y = height(cx, cz) + 2.3;
    const ds = [-0.8, 0, 0.8].flatMap((o) => [-1, 1].map((v) => probe(cx + (front ? o : 0), y + v, cz + (front ? 0 : o), dir)));
    const near = Math.min(...ds);
    if (near > 4 || Math.max(...ds) - near > 0.5) return;
    const m = new THREE.Mesh(posterGeo, posterMats[placed % posterMats.length]);
    m.position.set(cx + dir.x * (near - 0.08), y, cz + dir.z * (near - 0.08));
    m.rotation.y = front ? 0 : H;
    group.add(m);
    placed++;
  });

  // ---------- цифровые билборды ----------
  const screens = [0, 1, 2].map(() => canvasTex(512, 256, () => {}));
  const screenMats = screens.map((s) => new THREE.MeshBasicMaterial({ map: s.tex }));
  let slide = -1;
  const redraw = (n: number) =>
    screens.forEach((s, k) => {
      const [bg, title, sub, fg] = ADS[(n + k * 3) % ADS.length];
      s.g.fillStyle = bg;
      s.g.fillRect(0, 0, 512, 256);
      text(s.g, title, 256, 105, 76, fg, 480);
      text(s.g, sub, 256, 188, 32, "#fff", 480);
      s.g.fillStyle = "rgba(255,255,255,.07)";
      for (let y = 0; y < 256; y += 6) s.g.fillRect(0, y, 512, 2);
      s.tex.needsUpdate = true;
    });
  anim.push((t) => {
    const n = Math.floor(t / 4);
    if (n !== slide) redraw((slide = n));
  });
  const screenGeo = new THREE.PlaneGeometry(7, 3.5);
  const billboard = (x: number, y: number, z: number, k: number, ry = H / 2) => {
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.9, 0.3), new THREE.MeshLambertMaterial({ color: 0x111827 }));
    const scr = new THREE.Mesh(screenGeo, screenMats[k % 3]);
    scr.position.z = 0.17;
    frame.position.y = scr.position.y = 0;
    g.add(frame, scr);
    for (const s of [-2.6, 2.6]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3, 0.25), frame.material);
      leg.position.set(s, -3.2, 0);
      g.add(leg);
    }
    g.position.set(x, y, z);
    g.rotation.y = ry;
    group.add(g);
  };
  // на крышах высоких домов
  let k = 0;
  city.footprints.forEach((f, i) => {
    if (f.tone !== 1 || i % 5 !== 1 || k >= 12) return;
    const x = (f.x0 + f.x1) / 2;
    const z = (f.z0 + f.z1) / 2;
    // на проезжих крышах щиты не ставим
    if (ROOFS.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)) return;
    ray.set(new THREE.Vector3(x, 60, z), new THREE.Vector3(0, -1, 0));
    ray.far = 80;
    const hit = ray.intersectObject(city.group, true)[0];
    if (!hit) return;
    billboard(x, hit.point.y + 4.4, z, k++);
  });

  // ---------- уличный декор ----------
  const free = (x: number, z: number, r: number) =>
    !isRoad(x, z) && !isWater(x, z) && Math.abs(x - RAIL_X) > 9 && !(z > RIVER.z0 - 6 && z < RIVER.z1 + 6) && !world.overlaps(x - r, x + r, z - r, z + r);
  const streets = EDGES.filter((e) => e.kind === "street" && e.len > 30);
  let n = 0;
  for (let i = 0; i < 620 && n < 120; i++) {
    const e = pick(streets);
    const s = 10 + rand() * (e.len - 20);
    const p = pointOn(e, s);
    const side = rand() < 0.5 ? 1 : -1;
    const x = p.x - p.dz * side * 7.5;
    const z = p.z + p.dx * side * 7.5;
    if (!free(x, z, 1.3)) continue;
    const rot = Math.atan2(p.dz * side, -p.dx * side); // лицом к дороге
    const y = height(x, z) + 0.14;
    const at = (lx: number, lz: number): [number, number] => [x + lx * Math.cos(rot) + lz * Math.sin(rot), z - lx * Math.sin(rot) + lz * Math.cos(rot)];
    const part = (lx: number, ly: number, lz: number, sx: number, sy: number, sz: number, c: number) => {
      const [px, pz] = at(lx, lz);
      b.box(px, y + ly, pz, sx, sy, sz, rgb(c), NO_TEX, rot);
    };
    const kind = n % 6;
    if (kind === 0) {
      // фуд-тележка с зонтиком
      part(0, 0.35, 0, 1.6, 0.8, 0.8, pick([0xef4444, 0x22c55e, 0x3b82f6]));
      part(-0.6, 0, 0.3, 0.3, 0.35, 0.15, 0x111827);
      part(0.6, 0, 0.3, 0.3, 0.35, 0.15, 0x111827);
      part(0, 1.1, 0, 0.1, 1.5, 0.1, 0x6b7280);
      b.cone(x, y + 2.5, z, 1.3, 0.6, 8, rgb(0xfacc15), rgb(0xef4444));
    } else if (kind === 1) {
      // остановка с ожидающими
      part(0, 0, -0.5, 3.2, 2.3, 0.12, 0x7dd3fc);
      part(0, 2.3, 0, 3.6, 0.15, 1.3, 0x1e3a8a);
      part(0, 0.45, -0.25, 2.4, 0.12, 0.45, 0x92400e);
      const [px, pz] = at(0.6, 0.2);
      const [qx, qz] = at(-0.7, 0.3);
      crowd.add(person(px, pz, { h: rot }), person(qx, qz, { h: rot, pose: "stand" }));
    } else if (kind === 2) {
      // телефонная будка
      part(0, 0, 0, 1, 2.4, 1, 0xdc2626);
      part(0, 0.6, 0, 1.02, 1.3, 0.7, 0xbae6fd);
      part(0, 2.4, 0, 1.15, 0.2, 1.15, 0x7f1d1d);
    } else if (kind === 3) {
      // газетный киоск
      part(0, 0, 0, 2.2, 2.1, 1.4, pick([0x0f766e, 0x7c3aed, 0xb45309]));
      part(0, 2.1, 0, 2.6, 0.25, 1.8, 0xf8fafc);
      part(0, 0.9, 0.72, 1.6, 0.8, 0.05, 0x111827);
    } else if (kind === 4) {
      // клумба-кадка и скамейка с людьми
      part(-0.8, 0, 0, 0.9, 0.6, 0.9, 0x78716c);
      part(-0.8, 0.6, 0, 0.7, 0.5, 0.7, 0x22c55e);
      part(0.8, 0.4, 0, 1.6, 0.12, 0.5, 0x92400e);
      const [px, pz] = at(0.8, 0.05);
      crowd.add(person(px, pz, { pose: "sit", h: rot }));
    } else {
      // уличный артист и зрители
      part(0, 0, 0, 0.6, 0.35, 0.6, 0x1f2937);
      crowd.add(person(x, z, { pose: "dance", lift: 0.35, h: rot, color: 0xec4899 }));
      const [px, pz] = at(1.4, -0.3);
      crowd.add(person(px, pz, { h: rot - H }));
    }
    world.circle(x, z, 0.8);
    n++;
  }
  // гирлянды флажков над улицами
  const colors = [0xef4444, 0xfacc15, 0x22c55e, 0x3b82f6, 0xec4899];
  streets.filter((_, i) => i % 9 === 3).forEach((e) => {
    const p = pointOn(e, e.len / 2 + 6);
    if (Math.abs(p.x - RAIL_X) < 14 || (p.z > RIVER.z0 - 8 && p.z < RIVER.z1 + 8)) return;
    for (let o = -6.5; o <= 6.5; o += 0.9) {
      const y = 5 + (o * o) / 40;
      const x = p.x - p.dz * o;
      const z = p.z + p.dx * o;
      b.box(x, height(x, z) + y, z, 0.4, 0.45, 0.4, rgb(colors[Math.abs(Math.round(o * 2)) % 5]));
    }
    for (const o of [-6.8, 6.8]) {
      const x = p.x - p.dz * o;
      const z = p.z + p.dx * o;
      b.box(x, height(x, z), z, 0.18, 6.2, 0.18, rgb(0x475569));
      world.circle(x, z, 0.2);
    }
  });
  // надувные зазывалы
  for (const [x, z] of [[-33, 46], [144, 64], [-160, 64], [66, -130], [310, 66]]) {
    const g = new THREE.Group();
    const mat = new THREE.MeshLambertMaterial({ color: pick(colors) });
    const segs = Array.from({ length: 6 }, (_, i) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.6 - i * 0.02, 0.8, 0.6), mat);
      g.add(m);
      return m;
    });
    g.position.set(x, height(x, z), z);
    group.add(g);
    anim.push((t) => {
      let off = 0;
      segs.forEach((m, i) => {
        off += Math.sin(t * 5 + i * 0.9 + x) * 0.07 * i;
        m.position.set(off, 0.4 + i * 0.75, off * 0.5);
        m.rotation.z = -off * 0.25;
      });
    });
  }
  // дирижабль с бегущей рекламой и вертолёт
  const blimp = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
  hull.scale.set(9, 3, 3);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.4), screenMats[0]);
  banner.position.z = 3.05;
  blimp.add(hull, banner);
  const heli = new THREE.Group();
  const hm = new THREE.MeshLambertMaterial({ color: 0x1d4ed8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 3), hm);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 3), hm);
  tail.position.z = -2.8;
  const rotor = new THREE.Mesh(new THREE.BoxGeometry(7, 0.08, 0.35), new THREE.MeshLambertMaterial({ color: 0x111827 }));
  rotor.position.y = 1;
  heli.add(body, tail, rotor);
  group.add(blimp, heli);
  anim.push((t) => {
    blimp.position.set(((t * 4 + 200) % 600) - 300, 34, -60);
    const a = t * 0.12;
    heli.position.set(Math.cos(a) * 130, 26 + Math.sin(t) * 0.5, Math.sin(a) * 100);
    heli.rotation.y = -a;
    rotor.rotation.y = t * 25;
  });

  // ---------- загород ----------
  for (let x = 258; x < COUNTRY.x1 + 60; x += 48)
    for (let z = -110; z < 230; z += 48) {
      if (z + 48 > RIVER.z0 && z < RIVER.z1) {
        b.flat(x, x + 48, z, RIVER.z0, 0.1, [1.15, 1.3, 0.95], GROUND.grass);
        b.flat(x, x + 48, RIVER.z0, RIVER.z1, -0.6, rgb(0x2f7fb5));
        b.flat(x, x + 48, RIVER.z1, z + 48, 0.1, [1.15, 1.3, 0.95], GROUND.grass);
      } else b.flat(x, x + 48, z, z + 48, 0.1, [1.15, 1.3, 0.95], GROUND.grass);
    }
  const roads = EDGES.filter((e) => e.kind === "road");
  for (const e of roads) {
    const start = e.pts[0].x < 189 ? 5 : 0;
    for (let s = start; s < e.len; s += 3) {
      const p = pointOn(e, s);
      const q = pointOn(e, Math.min(e.len, s + 3.4));
      const strip = (o0: number, o1: number, lift: number, col: [number, number, number], layer = NO_TEX) =>
        b.quad(
          [p.x - p.dz * o0, height(p.x, p.z) + lift, p.z + p.dx * o0], [p.x - p.dz * o1, height(p.x, p.z) + lift, p.z + p.dx * o1],
          [q.x - q.dz * o1, height(q.x, q.z) + lift, q.z + q.dx * o1], [q.x - q.dz * o0, height(q.x, q.z) + lift, q.z + q.dx * o0], col, layer,
        );
      const lift = 0.17 + (e.id % 3) * 0.004;
      strip(-5, 5, lift, [0.95, 0.97, 1.02], GROUND.asphalt);
      strip(-4.7, -4.45, lift + 0.02, rgb(0xe9e7df));
      strip(4.45, 4.7, lift + 0.02, rgb(0xe9e7df));
      if (Math.floor(s / 3) % 2 === 0) strip(-0.12, 0.12, lift + 0.025, rgb(0xf2b72c));
    }
  }
  const clear = (x: number, z: number, r: number) => {
    for (let a = 0; a < 8; a++) if (isRoad(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r)) return false;
    return !isRoad(x, z) && !world.overlaps(x - r, x + r, z - r, z + r);
  };
  const house = (name: string, x: number, z: number, rot: number) => {
    const f = b.footprint(name, x, z, rot, 1);
    if (world.overlaps(f.x0, f.x1, f.z0, f.z1) || isRoad(f.x0, f.z0) || isRoad(f.x1, f.z1) || isRoad(f.x0, f.z1) || isRoad(f.x1, f.z0)) return;
    b.place(name, x, height(x, z) + 0.12, z, rot);
    world.box(f.x0 + 0.3, f.x1 - 0.3, f.z0 + 0.3, f.z1 - 0.3);
    city.footprints.push({ ...f, tone: 0 });
  };
  // деревня
  for (let x = 436; x < 530; x += 13) {
    house(pick(["bungalow", "ranch", "house1F", "cubic"]), x, 66, 0);
    house(pick(["bungalow", "ranch", "house1F"]), x + 4, 96, Math.PI);
    b.place("fenceWhite", x + 2, 0.12, 72.6, 0);
    crowd.add(person(x + 5, 73.5, { pose: rand() < 0.5 ? "work" : "stand" }));
  }
  // ферма: поля, амбар, стога, мельницы
  for (let i = 0; i < 9; i++) b.flat(268, 318, 46 + i * 5, 49.6 + i * 5, 0.13, rgb(i % 2 ? 0xd9a93a : 0x6b8f2a), GROUND.soil);
  b.box(330, 0.1, 108, 12, 5, 9, rgb(0xb91c1c));
  b.cone(330, 5.1, 108, 9, 3.4, 4, rgb(0x57534e));
  b.box(330, 0.1, 112.55, 3, 3.4, 0.1, rgb(0xf5f5f4));
  world.box(324, 336, 103.5, 112.5);
  for (let i = 0; i < 26; i++) {
    const x = 262 + rand() * 66;
    const z = 100 + rand() * 40;
    if (!clear(x, z, 1.5)) continue;
    b.box(x, 0.1, z, 1.8, 1.1, 1.2, rgb(0xeab308), NO_TEX, rand() * 3);
    world.circle(x, z, 0.9);
  }
  for (const [x, z] of [[292, 136], [460, 130], [600, 138]]) {
    b.cone(x, 0, z, 2.6, 9, 6, rgb(0xf5f5f4), rgb(0xd6d3d1));
    world.circle(x, z, 2);
    const blades = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 6, 0.1), new THREE.MeshLambertMaterial({ color: 0x92400e }));
      arm.position.y = 3;
      const pivot = new THREE.Group();
      pivot.rotation.z = i * H;
      pivot.add(arm);
      blades.add(pivot);
    }
    blades.position.set(x, 8, z + 1.4);
    group.add(blades);
    anim.push((t) => (blades.rotation.z = t * 0.9));
  }
  // озеро
  const lake = new THREE.Mesh(new THREE.CircleGeometry(24, 36).rotateX(-H), new THREE.MeshPhongMaterial({ color: 0x3b9bd1, shininess: 80 }));
  lake.position.set(566, 0.14, 62);
  lake.scale.z = 0.8;
  group.add(lake);
  world.circle(566, 62, 19);
  // аэропорт: полоса, ангары, самолёт
  b.flat(470, 630, -12, -2, 0.14, [0.6, 0.62, 0.66], GROUND.concrete);
  for (let x = 476; x < 626; x += 9) b.flat(x, x + 4, -7.3, -6.7, 0.16, rgb(0xffffff));
  for (const x of [500, 522]) {
    b.box(x, 0.1, 32, 16, 6, 12, rgb(0x94a3b8));
    b.box(x, 6.1, 32, 17, 0.8, 13, rgb(0x475569));
    b.box(x, 0.1, 25.9, 9, 4.4, 0.2, rgb(0x1f2937));
    world.box(x - 8, x + 8, 26, 38);
    city.footprints.push({ x0: x - 8, x1: x + 8, z0: 26, z1: 38, tone: 1 });
  }
  b.box(554, 0.1, 34, 10, 9, 10, rgb(0xf1f5f9));
  b.box(554, 9.1, 34, 13, 3, 13, rgb(0x38bdf8));
  world.box(549, 559, 29, 39);
  const plane = new THREE.Group();
  const white = new THREE.MeshLambertMaterial({ color: 0xf8fafc });
  const red = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
  const part = (sx: number, sy: number, sz: number, x: number, y: number, z: number, m: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    plane.add(mesh);
  };
  part(16, 2.2, 2.2, 0, 0, 0, white);
  part(3, 0.3, 17, 0, 0, 0, white);
  part(1.6, 3, 0.3, -7.2, 2, 0, red);
  part(1.6, 0.25, 6, -7.2, 0.4, 0, white);
  group.add(plane);
  // самолёт разбегается по полосе и взлетает
  anim.push((t) => {
    const q = (t % 40) / 40;
    const run = Math.max(0, q - 0.3) / 0.7;
    plane.position.set(480 + run * run * 420, 1.6 + Math.max(0, run - 0.45) ** 2 * 90, -7);
    plane.rotation.z = Math.max(0, run - 0.45) * 0.4;
  });
  // лес и кусты за городом
  for (let i = 0; i < 1100; i++) {
    const x = 230 + rand() * (COUNTRY.x1 + 40 - 230);
    const z = -60 + rand() * 260;
    const outside = x > COUNTRY.x1 || z < COUNTRY.z0 || z > COUNTRY.z1;
    if (z > RIVER.z0 - 2 && z < RIVER.z1 + 2) continue;
    if (!outside && (rand() < 0.55 || !clear(x, z, 7) || (x > 260 && x < 322 && z > 40 && z < 94) || (z < 42 && x > 468) || (z > 56 && z < 102 && x > 428 && x < 534) || Math.hypot(x - 566, z - 62) < 27 || (x > 270 && x < 385 && z > 86 && z < 135))) continue;
    b.place(pick(["pine", "birch", "oak", "pine"]), x, height(x, z), z, rand() * 6, 0.8 + rand() * 0.6);
    if (!outside) world.circle(x, z, 0.5);
  }
  // таксомоторы и указатели за городом
  const carMat = cityMaterial();
  for (const [name, x, z, ry] of [["van", 476, 72, H], ["compact", 508, 90, -H], ["car_stationwagon", 340, 108, 0], ["van", 536, 22, 0]] as const) {
    const c = buildCar(name, carMat).group;
    c.position.set(x, height(x, z), z);
    c.rotation.y = ry;
    group.add(c);
    world.circle(x, z, 1.6);
  }
  const sign = (title: string, col: string, sub: string, x: number, z: number, ry = -H / 2) => {
    const s = signBoard(title, col, sub);
    s.position.set(x, height(x, z), z);
    s.rotation.y = ry;
    group.add(s);
    world.circle(x, z, 0.4);
  };
  sign("БЕРЁЗОВКА", "#166534", "деревня", 424, 89);
  sign("АЭРОПОРТ", "#1d4ed8", "«Южный» →", 446, 20);
  sign("ЗАГОРОД", "#0f766e", "Берёзовка · Аэропорт →", 220, 9);
  sign("ТРЮК-ПАРК", "#c2410c", "разгонись и лети", 286, 90);
  billboard(248, 6.4, -12, 0, 0);
  billboard(300, 6.4, -9, 1, 0);
  billboard(456, 6.4, 24, 2, 0);
  billboard(-20, 6.4, -186, 1, 0);

  group.add(b.build());
  return { group, animate: (t, night) => {
    for (const f of anim) f(t, night);
  } };
}
