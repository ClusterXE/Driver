import * as THREE from "three";
import { atlas, model } from "./assets";

export const S = 5; // масштаб ассетов
export const TILE = 10; // метров на тайл
export const PERIOD = 4; // дорога каждые 4 тайла
export const NODES = 8; // перекрёстков по стороне
export const GRID = (NODES - 1) * PERIOD + 1;
export const SPAN = PERIOD * TILE; // расстояние между перекрёстками (40 м)
export const HALF = ((NODES - 1) * SPAN) / 2;
export const ROAD_HALF = 5;
export const ROAD_Y = 0.07 * S;
export const LANE = 1.6;

export const nodePos = (i: number) => i * SPAN - HALF;

export type V2 = { x: number; z: number };

export interface Spot {
  x: number;
  z: number; // точка у тротуара
  horizontal: boolean; // дорога идёт вдоль X
  side: number; // +1/-1 сторона дороги
  name: string;
}

const STREETS_H = ["Ленина", "Садовая", "Мира", "Гагарина", "Пушкина", "Советская", "Лесная", "Парковая"];
const STREETS_V = ["Невский пр.", "Тверская", "Арбат", "Речная", "Победы", "Кирова", "Вокзальная", "Южная"];

export function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export function spotName(x: number, z: number, horizontal: boolean) {
  const house = Math.abs(Math.round((horizontal ? x + HALF : z + HALF) / 4)) * 2 + 1;
  const idx = Math.max(0, Math.min(NODES - 1, Math.round(((horizontal ? z : x) + HALF) / SPAN)));
  return horizontal ? `ул. ${STREETS_H[idx]}, ${house}` : `${STREETS_V[idx]}, ${house}`;
}

export function randomSpot(rand = Math.random): Spot {
  const horizontal = rand() < 0.5;
  const line = Math.floor(rand() * NODES);
  const seg = Math.floor(rand() * (NODES - 1));
  const along = nodePos(seg) + 11 + rand() * (SPAN - 22);
  // сторона, смотрящая внутрь города
  let side = rand() < 0.5 ? 1 : -1;
  if (line === 0) side = 1;
  if (line === NODES - 1) side = -1;
  const across = nodePos(line) + side * 3.4;
  const x = horizontal ? along : across;
  const z = horizontal ? across : along;
  return { x, z, horizontal, side, name: spotName(x, z, horizontal) };
}

// Заправка + сервис
export const STATION: Spot = {
  x: nodePos(3) + 20,
  z: nodePos(4) - 3.4,
  horizontal: true,
  side: -1,
  name: "АЗС «Заправь-ка»",
};
const STATION_BLOCK = { i: 3, j: 3 };

/** Сигнал светофора: фаза для движения по оси */
export function lightState(time: number, ni: number, nj: number, horizontal: boolean): "g" | "y" | "r" {
  const cycle = 18;
  const t = (time + ((ni * 7 + nj * 3) % 5) * 3.6) % cycle;
  const h: "g" | "y" | "r" = t < 7 ? "g" : t < 9 ? "y" : "r";
  const v: "g" | "y" | "r" = t < 9 ? "r" : t < 16 ? "g" : "y";
  return horizontal ? h : v;
}
export const hasLight = (i: number, j: number) => i > 0 && i < NODES - 1 && j > 0 && j < NODES - 1;

// ---------- Маршрутизация (Дейкстра по перекрёсткам) ----------

function segmentOf(p: V2): { horizontal: boolean; line: number; seg: number; along: number } {
  const lx = Math.max(0, Math.min(NODES - 1, Math.round((p.x + HALF) / SPAN)));
  const lz = Math.max(0, Math.min(NODES - 1, Math.round((p.z + HALF) / SPAN)));
  const dx = Math.abs(p.x - nodePos(lx));
  const dz = Math.abs(p.z - nodePos(lz));
  const horizontal = dz < dx;
  const along = horizontal ? p.x : p.z;
  const seg = Math.max(0, Math.min(NODES - 2, Math.floor((along + HALF) / SPAN)));
  return { horizontal, line: horizontal ? lz : lx, seg, along };
}

export function findRoute(from: V2, heading: number, to: V2): V2[] {
  const a = segmentOf(from);
  const b = segmentOf(to);
  const pt = (s: typeof a, along: number): V2 =>
    s.horizontal ? { x: along, z: nodePos(s.line) } : { x: nodePos(s.line), z: along };
  const ends = (s: typeof a): [number, number][] =>
    s.horizontal
      ? [[s.seg, s.line], [s.seg + 1, s.line]]
      : [[s.line, s.seg], [s.line, s.seg + 1]];
  const start = pt(a, a.along);
  const goal = pt(b, b.along);
  if (a.horizontal === b.horizontal && a.line === b.line && a.seg === b.seg) return [start, goal];

  const N = NODES * NODES;
  const dist = new Array<number>(N).fill(Infinity);
  const prev = new Array<number>(N).fill(-1);
  const done = new Array<boolean>(N).fill(false);
  const fx = Math.sin(heading);
  const fz = Math.cos(heading);
  for (const [i, j] of ends(a)) {
    const vx = nodePos(i) - start.x;
    const vz = nodePos(j) - start.z;
    const d = Math.hypot(vx, vz);
    const back = d > 2 && (vx * fx + vz * fz) / d < -0.3 ? 25 : 0; // штраф за разворот
    dist[j * NODES + i] = d + back;
  }
  for (;;) {
    let u = -1;
    for (let k = 0; k < N; k++) if (!done[k] && dist[k] < Infinity && (u < 0 || dist[k] < dist[u])) u = k;
    if (u < 0) break;
    done[u] = true;
    const i = u % NODES;
    const j = Math.floor(u / NODES);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di;
      const nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= NODES || nj >= NODES) continue;
      const v = nj * NODES + ni;
      // небольшой штраф за повороты делает маршрут прямее
      let turn = 0;
      if (prev[u] >= 0) {
        const pi = prev[u] % NODES;
        const pj = Math.floor(prev[u] / NODES);
        if ((i - pi !== di || j - pj !== dj)) turn = 4;
      }
      const nd = dist[u] + SPAN + turn;
      if (nd < dist[v]) {
        dist[v] = nd;
        prev[v] = u;
      }
    }
  }
  let best = -1;
  let bd = Infinity;
  for (const [i, j] of ends(b)) {
    const k = j * NODES + i;
    const d = dist[k] + Math.hypot(nodePos(i) - goal.x, nodePos(j) - goal.z);
    if (d < bd) {
      bd = d;
      best = k;
    }
  }
  const path: V2[] = [goal];
  let u = best;
  while (u >= 0) {
    path.unshift({ x: nodePos(u % NODES), z: nodePos(Math.floor(u / NODES)) });
    u = prev[u];
  }
  path.unshift(start);
  return path;
}

export function routeLength(p: V2[]) {
  let l = 0;
  for (let i = 1; i < p.length; i++) l += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
  return l;
}

// ---------- Коллизии ----------

export interface Box {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}
export const BLOCKS: Box[] = [];
for (let i = 0; i < NODES - 1; i++)
  for (let j = 0; j < NODES - 1; j++)
    BLOCKS.push({
      x0: nodePos(i) + ROAD_HALF,
      x1: nodePos(i + 1) - ROAD_HALF,
      z0: nodePos(j) + ROAD_HALF,
      z1: nodePos(j + 1) - ROAD_HALF,
    });
export const OUTER = HALF + ROAD_HALF;

// ---------- Построение сцены ----------

export interface CityVisuals {
  group: THREE.Group;
  cutout: { uCar: { value: THREE.Vector3 }; uRadius: { value: number } };
  material: THREE.MeshLambertMaterial;
  groundMats: THREE.MeshLambertMaterial[];
  lampGlow: THREE.MeshBasicMaterial;
  lampPool: THREE.MeshBasicMaterial;
  windowMat: THREE.MeshBasicMaterial;
  lamps: { mesh: THREE.InstancedMesh; info: { i: number; j: number; horizontal: boolean }[] };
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

export function buildCity(): CityVisuals {
  const group = new THREE.Group();
  const rand = rng(12345);
  const groundMat = new THREE.MeshLambertMaterial({ map: atlas() });
  const propMat = new THREE.MeshLambertMaterial({ map: atlas() });
  const buildingMat = new THREE.MeshLambertMaterial({ map: atlas() });

  // «Рентген»: здания, заслоняющие машину, становятся сетчатыми
  const cutout = { uCar: { value: new THREE.Vector3() }, uRadius: { value: 100 } };
  buildingMat.onBeforeCompile = (sh) => {
    sh.uniforms.uCar = cutout.uCar;
    sh.uniforms.uRadius = cutout.uRadius;
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uCar; uniform float uRadius;")
      .replace(
        "#include <clipping_planes_fragment>",
        `#include <clipping_planes_fragment>
        float dScr = distance(gl_FragCoord.xy, uCar.xy);
        if (gl_FragCoord.z < uCar.z && dScr < uRadius) {
          float k = smoothstep(uRadius * 0.7, uRadius, dScr);
          vec2 q = mod(floor(gl_FragCoord.xy), 4.0);
          float n = (mod(q.x * 2.0 + q.y * 3.0, 4.0) * 4.0 + mod(q.x + q.y * 2.0, 4.0)) / 16.0;
          if (n >= k + 0.1) discard;
        }`
      );
  };

  const lists = new Map<string, { m: THREE.Matrix4; mat: THREE.Material }[]>();
  const dummy = new THREE.Object3D();
  const place = (name: string, x: number, y: number, z: number, rot = 0, mat: THREE.Material = propMat, s = S, sy = s) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(s, sy, s);
    dummy.updateMatrix();
    const key = name + "|" + mat.uuid;
    if (!lists.has(key)) lists.set(key, []);
    lists.get(key)!.push({ m: dummy.matrix.clone(), mat });
  };
  const H = Math.PI / 2;
  const tilePos = (i: number) => i * TILE - HALF;
  const last = GRID - 1;

  // Дороги
  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      const vr = i % PERIOD === 0;
      const hr = j % PERIOD === 0;
      if (!vr && !hr) continue;
      const x = tilePos(i);
      const z = tilePos(j);
      let name = "road_straight";
      let rot = 0;
      if (vr && hr) {
        const cx = i === 0 || i === last;
        const cz = j === 0 || j === last;
        if (cx && cz) {
          name = "road_corner";
          rot = i === 0 ? (j === 0 ? 0 : 1) : j === 0 ? 3 : 2;
        } else if (cx || cz) {
          name = "road_tsplit";
          rot = j === 0 ? 3 : j === last ? 1 : i === 0 ? 0 : 2;
        } else name = "road_junction";
      } else {
        rot = hr ? 1 : 0;
        const off = (hr ? i : j) % PERIOD;
        if (off === 2 && ((hr ? j + i : i + j) % 3 === 0)) name = "road_straight_crossing";
      }
      place(name, x, 0, z, rot * H, groundMat);
    }
  }

  // Кварталы
  const buildings = "ABCDEFGH".split("").map((l) => "building_" + l);
  const winMatrices: THREE.Matrix4[] = [];
  for (let bi = 0; bi < NODES - 1; bi++) {
    for (let bj = 0; bj < NODES - 1; bj++) {
      const isStation = bi === STATION_BLOCK.i && bj === STATION_BLOCK.j;
      const park = !isStation && (bi * 3 + bj * 5) % 9 === 4;
      for (let a = 0; a < 3; a++) {
        for (let b = 0; b < 3; b++) {
          const x = tilePos(bi * PERIOD + 1 + a);
          const z = tilePos(bj * PERIOD + 1 + b);
          const center = a === 1 && b === 1;
          const stationRow = isStation && b === 2;
          if (park || center || stationRow) {
            place("base", x, 0, z, 0, groundMat);
            if (stationRow) continue;
            const count = park ? 5 : 3;
            for (let k = 0; k < count; k++) {
              const px = x + (rand() - 0.5) * 8;
              const pz = z + (rand() - 0.5) * 8;
              if (park) {
                place("bush", px, 0.5, pz, rand() * 6, propMat, S * (1.3 + rand() * 1.6));
              } else {
                const items = ["bush", "dumpster", "box_A", "box_B", "trash_A", "bush"];
                place(items[Math.floor(rand() * items.length)], px, 0.5, pz, Math.floor(rand() * 4) * H);
              }
            }
            if (park && center) place("watertower", x, 0.5, z, 0, buildingMat, S * 2);
            else if (park && rand() < 0.7) place("bench", x, 0.5, z + 2, 0, propMat, S * 1.2);
            continue;
          }
          // фасад (+Z модели) смотрит на ближайшую дорогу
          let rot: number;
          if (b === 2) rot = 0;
          else if (b === 0) rot = Math.PI;
          else rot = a === 0 ? -H : H;
          const name = buildings[Math.floor(rand() * buildings.length)];
          const sy = S * (0.75 + rand() * 0.25);
          place(name, x, 0, z, rot, buildingMat, S, sy);
          // светящиеся окна ночью — на боковых гранях крыши/фасада
          if (rand() < 0.55) {
            const fx = Math.sin(rot);
            const fz = Math.cos(rot);
            const along = (rand() - 0.5) * 5;
            dummy.position.set(x + fx * 4.15 + fz * along, sy * (0.55 + Math.floor(rand() * 2) * 0.45), z + fz * 4.15 - fx * along);
            dummy.rotation.set(0, rot, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            winMatrices.push(dummy.matrix.clone());
          }
        }
      }
    }
  }

  // Наружная кромка — тротуары и кусты
  for (let i = -2; i < GRID + 2; i++) {
    for (const k of [-2, -1, GRID, GRID + 1]) {
      for (const [x, z] of [[tilePos(i), tilePos(k)], [tilePos(k), tilePos(i)]]) {
        place("base", x, -0.02, z, 0, groundMat);
        if (rand() < 0.35) place("bush", x + (rand() - 0.5) * 6, 0.4, z + (rand() - 0.5) * 6, 0, propMat, S * 2);
      }
    }
  }

  // Фонари, скамейки, гидранты
  const poolMatrices: THREE.Matrix4[] = [];
  const headMatrices: THREE.Matrix4[] = [];
  const addLamp = (x: number, z: number, rot: number) => {
    place("streetlight", x, 0.5, z, rot);
    // плафон вынесен в сторону локального -X
    const hx = x - Math.cos(rot) * 1;
    const hz = z + Math.sin(rot) * 1;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.position.set(hx, 5.15, hz);
    dummy.updateMatrix();
    headMatrices.push(dummy.matrix.clone());
    dummy.position.set(hx - Math.cos(rot) * 1.5, ROAD_Y + 0.06, hz + Math.sin(rot) * 1.5);
    dummy.updateMatrix();
    poolMatrices.push(dummy.matrix.clone());
  };
  for (let line = 0; line < NODES; line++) {
    for (let seg = 0; seg < NODES - 1; seg++) {
      const m = nodePos(seg) + SPAN / 2 + 5;
      const l = nodePos(line);
      addLamp(l + 4.75, m, 0);
      addLamp(m - 10, l - 4.75, H);
      if (rand() < 0.5) place("firehydrant", l - 4.75, 0.5, nodePos(seg) + 9 + rand() * 20);
      if (rand() < 0.4) place("trash_A", nodePos(seg) + 9 + rand() * 20, 0.5, l + 4.7);
    }
  }

  // Светофоры
  const lampInfo: { i: number; j: number; horizontal: boolean }[] = [];
  const lampPos: THREE.Vector3[] = [];
  for (let i = 0; i < NODES; i++) {
    for (let j = 0; j < NODES; j++) {
      if (!hasLight(i, j)) continue;
      const x = nodePos(i);
      const z = nodePos(j);
      // 4 светофора: у каждого въезда справа по ходу
      const arms: [number, number, number, boolean][] = [
        [-4.7, 4.7, -H, true],
        [4.7, -4.7, H, true],
        [-4.7, -4.7, Math.PI, false],
        [4.7, 4.7, 0, false],
      ];
      for (const [dx, dz, rot, horizontal] of arms) {
        place("trafficlight_A", x + dx, 0.5, z + dz, rot);
        lampInfo.push({ i, j, horizontal });
        lampPos.push(new THREE.Vector3(x + dx, 4.6, z + dz));
      }
    }
  }

  for (const [key, list] of lists) {
    const name = key.split("|")[0];
    for (const part of model(name)) {
      const mesh = new THREE.InstancedMesh(part.geo, list[0].mat, list.length);
      list.forEach((e, k) => mesh.setMatrixAt(k, e.m));
      mesh.receiveShadow = true;
      mesh.castShadow = !name.startsWith("road") && name !== "base";
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }

  const lampMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.42, 10, 8),
    new THREE.MeshBasicMaterial({ toneMapped: false }),
    lampPos.length
  );
  lampPos.forEach((p, k) => {
    lampMesh.setMatrixAt(k, new THREE.Matrix4().setPosition(p));
    lampMesh.setColorAt(k, new THREE.Color(0xff0000));
  });
  group.add(lampMesh);

  const instanced = (geo: THREE.BufferGeometry, mat: THREE.Material, ms: THREE.Matrix4[]) => {
    const mesh = new THREE.InstancedMesh(geo, mat, ms.length);
    ms.forEach((m, k) => mesh.setMatrixAt(k, m));
    mesh.computeBoundingSphere();
    group.add(mesh);
  };
  const lampGlow = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0 });
  instanced(new THREE.SphereGeometry(0.28, 8, 6), lampGlow, headMatrices);
  const pool = new THREE.PlaneGeometry(9, 9);
  pool.rotateX(-Math.PI / 2);
  const lampPool = new THREE.MeshBasicMaterial({
    map: glowTexture(),
    color: 0xffc766,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  instanced(pool, lampPool, poolMatrices);
  const windowMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0 });
  instanced(new THREE.PlaneGeometry(0.85, 1.05), windowMat, winMatrices);

  // Подложка
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1400, 1400), new THREE.MeshLambertMaterial({ color: 0x6f9a62 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.15;
  ground.receiveShadow = true;
  group.add(ground);

  buildStation(group);

  return {
    group,
    cutout,
    material: propMat,
    groundMats: [groundMat],
    lampGlow,
    lampPool,
    windowMat,
    lamps: { mesh: lampMesh, info: lampInfo },
  };
}

function textSprite(text: string, bg: string) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(0, 0, 256, 64, 16);
  g.fill();
  g.fillStyle = "#fff";
  g.font = "bold 25px system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, 128, 34);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t }));
  s.scale.set(8, 2, 1);
  return s;
}

function buildStation(group: THREE.Group) {
  const x = STATION.x;
  const z = STATION.z - 7;
  const mat = (c: number) => new THREE.MeshLambertMaterial({ color: c });
  const box = (w: number, h: number, d: number, c: number, px: number, py: number, pz: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c));
    m.position.set(px, py, pz);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  box(14, 0.6, 7, 0xf4f4f0, x, 5.2, z);
  box(14.2, 0.35, 7.2, 0xe5484d, x, 5, z);
  for (const dx of [-5.5, 5.5]) box(0.5, 4.6, 0.5, 0xd8dde0, x + dx, 2.8, z);
  for (const dx of [-2.5, 2.5]) {
    box(1, 2, 0.8, 0xe5484d, x + dx, 1.5, z);
    box(0.7, 0.6, 0.85, 0x223344, x + dx, 2, z);
  }
  const sign = textSprite("⛽ АЗС · СЕРВИС", "#d63a3f");
  sign.position.set(x, 7.5, z);
  group.add(sign);
  const pad = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 3.2),
    new THREE.MeshBasicMaterial({ color: 0x35d07f, transparent: true, opacity: 0.35, depthWrite: false })
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(STATION.x, ROAD_Y + 0.08, STATION.z);
  group.add(pad);
}
