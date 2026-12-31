// Погодные эффекты вокруг камеры: листья, дождь с брызгами, снег, туман и тени облаков.
import * as THREE from "three";
import type { WeatherId } from "./economy";
import { height, isWater } from "./map";

const LEAVES = 150;
const DROPS = 1700;
const SPLASHES = 130;
const R = 34;

/** силуэт листа: зубчатый край, черешок и тёмная центральная жилка */
function leafGeometry(outline: [number, number][]) {
  const pos: number[] = [];
  const col: number[] = [];
  const tri = (a: number[], b: number[], c: number[], k: number) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    for (let i = 0; i < 3; i++) col.push(k, k, k);
  };
  // половинки согнуты вдоль жилки — лист объёмный, а не плоский клочок
  const fold = (x: number, y: number) => [x, y, Math.abs(x) * 0.45];
  const full: [number, number][] = [...outline, ...outline.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])];
  for (let i = 0; i < full.length; i++) {
    const a = full[i];
    const b = full[(i + 1) % full.length];
    tri([0, 0, 0], fold(a[0], a[1]), fold(b[0], b[1]), a[0] + b[0] >= 0 ? 1 : 0.78);
  }
  const top = outline[outline.length - 1][1];
  const bottom = outline[0][1];
  tri([-0.035, bottom, 0.02], [0.035, bottom, 0.02], [0, top * 0.92, 0.02], 0.42);
  tri([-0.03, bottom - 0.3, 0.02], [0.03, bottom - 0.3, 0.02], [0, bottom + 0.05, 0.02], 0.36);
  for (const s of [-1, 1])
    for (const y of [-0.2, 0.08]) tri([0, y, 0.025], [0, y + 0.07, 0.025], [s * 0.26, y + 0.22, 0.15], 0.5);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}

const BIRCH: [number, number][] = [[0, -0.5], [0.24, -0.34], [0.2, -0.24], [0.36, -0.12], [0.3, -0.02], [0.37, 0.1], [0.24, 0.16], [0.24, 0.3], [0.1, 0.34], [0, 0.6]];
const MAPLE: [number, number][] = [[0, -0.36], [0.34, -0.46], [0.27, -0.2], [0.58, -0.04], [0.34, 0.02], [0.46, 0.34], [0.18, 0.2], [0.14, 0.34], [0, 0.6]];

function softDot(color = "255,255,255") {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const g = cv.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${color},1)`);
  grad.addColorStop(0.45, `rgba(${color},0.7)`);
  grad.addColorStop(1, `rgba(${color},0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
}

interface Leaf {
  x: number;
  y: number;
  z: number;
  phase: number;
  spin: number;
  rest: number;
  size: number;
}

export class WeatherFx {
  private leafMeshes: THREE.InstancedMesh[];
  private leaves: Leaf[] = [];
  private rain: THREE.LineSegments;
  private rainPos = new Float32Array(DROPS * 6);
  private splashes: THREE.InstancedMesh;
  private splash: { x: number; y: number; z: number; t: number }[] = [];
  private snow: THREE.Points[];
  private fog: THREE.Sprite[] = [];
  private shade: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    const leafMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true, emissive: 0x241604 });
    this.leafMeshes = [leafGeometry(BIRCH), leafGeometry(MAPLE)].map((g) => new THREE.InstancedMesh(g, leafMat, LEAVES / 2));
    const palette = [0xe0a21f, 0xd4621c, 0xa63a1e, 0x8a9a2e, 0xc98a1a, 0x7a4a20];
    const color = new THREE.Color();
    this.leafMeshes.forEach((m, k) => {
      for (let i = 0; i < LEAVES / 2; i++) m.setColorAt(i, color.setHex(palette[(i * 5 + k * 2) % palette.length]));
      m.frustumCulled = false;
      scene.add(m);
    });
    for (let i = 0; i < LEAVES; i++)
      this.leaves.push({ x: (Math.random() - 0.5) * R * 2, y: Math.random() * 11, z: (Math.random() - 0.5) * R * 2, phase: Math.random() * 6.3, spin: (Math.random() - 0.5) * 5, rest: 0, size: 0.55 + Math.random() * 0.3 });

    for (let i = 0; i < DROPS; i++) {
      this.rainPos[i * 6] = (Math.random() - 0.5) * 100;
      this.rainPos[i * 6 + 1] = Math.random() * 36;
      this.rainPos[i * 6 + 2] = (Math.random() - 0.5) * 100;
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xbcd4f0, transparent: true, opacity: 0.42, depthWrite: false }));
    this.splashes = new THREE.InstancedMesh(new THREE.RingGeometry(0.6, 1, 10).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xdcebff, transparent: true, opacity: 0.55, depthWrite: false }), SPLASHES);
    for (let i = 0; i < SPLASHES; i++) this.splash.push({ x: 0, y: -50, z: 0, t: Math.random() });

    const dot = softDot();
    this.snow = [[900, 3], [700, 5], [350, 8]].map(([n, size]) => {
      const p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) p.set([(Math.random() - 0.5) * 100, Math.random() * 30, (Math.random() - 0.5) * 100], i * 3);
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(p, 3));
      return new THREE.Points(g, new THREE.PointsMaterial({ map: dot, size, sizeAttenuation: false, transparent: true, depthWrite: false, opacity: 0.95 }));
    });

    const mist = softDot("215,224,234");
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: mist, transparent: true, depthWrite: false, opacity: 0, fog: false }));
      s.scale.set(22 + (i % 5) * 5, 8 + (i % 3) * 2, 1);
      s.userData = { x: (Math.random() - 0.5) * 90, z: (Math.random() - 0.5) * 90 };
      this.fog.push(s);
      scene.add(s);
    }
    this.shade = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: softDot("20,30,55"), transparent: true, opacity: 0.2, depthWrite: false }),
      7,
    );
    for (const o of [this.rain, this.splashes, this.shade, ...this.snow]) {
      o.frustumCulled = false;
      o.visible = false;
      scene.add(o);
    }
  }

  update(dt: number, weather: WeatherId, focus: THREE.Vector3, time: number, raining: boolean, wet: number, fogK: number) {
    const storm = weather === "storm";
    this.updateLeaves(dt, weather, focus, time);

    this.rain.visible = this.splashes.visible = raining && wet > 0.15;
    if (this.rain.visible) {
      const p = this.rainPos;
      const slant = storm ? 0.55 : 0.18;
      const fall = storm ? 40 : 28;
      const len = storm ? 1.7 : 1.05;
      for (let i = 0; i < p.length; i += 6) {
        p[i] += slant * fall * dt;
        p[i + 1] -= fall * dt;
        if (p[i + 1] < 0) p[i + 1] += 36;
        if (p[i] > 50) p[i] -= 100;
        p[i + 3] = p[i] - slant * len;
        p[i + 4] = p[i + 1] + len;
        p[i + 5] = p[i + 2];
      }
      this.rain.geometry.getAttribute("position").needsUpdate = true;
      this.rain.geometry.setDrawRange(0, (storm ? DROPS : DROPS * 0.65 | 0) * 2);
      this.rain.position.copy(focus);
      this.splash.forEach((s, i) => {
        s.t += dt * 3.2;
        if (s.t >= 1) {
          s.t %= 1;
          s.x = focus.x + (Math.random() - 0.5) * 60;
          s.z = focus.z + (Math.random() - 0.5) * 60;
          s.y = isWater(s.x, s.z) ? -50 : height(s.x, s.z) + 0.24;
        }
        this.dummy.position.set(s.x, s.y, s.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(0.06 + s.t * 0.34);
        this.dummy.updateMatrix();
        this.splashes.setMatrixAt(i, this.dummy.matrix);
      });
      this.splashes.instanceMatrix.needsUpdate = true;
    }

    const snowing = weather === "snow";
    this.snow.forEach((pts, k) => {
      pts.visible = snowing;
      if (!snowing) return;
      const attr = pts.geometry.getAttribute("position") as THREE.BufferAttribute;
      const a = attr.array as Float32Array;
      for (let i = 0; i < a.length; i += 3) {
        a[i] += (Math.sin(time * 0.9 + i) * 0.9 + 0.5) * dt;
        a[i + 1] -= dt * (2 + k * 1.1);
        a[i + 2] += Math.cos(time * 0.7 + i * 0.5) * 0.6 * dt;
        if (a[i + 1] < 0) a[i + 1] += 30;
        if (a[i] > 50) a[i] -= 100;
      }
      attr.needsUpdate = true;
      pts.position.copy(focus);
    });

    this.fog.forEach((s) => {
      const u = s.userData as { x: number; z: number };
      u.x = ((u.x + dt * 1.4 + 45) % 90) - 45;
      const m = s.material;
      m.opacity = Math.max(0, fogK - 0.5) * 0.6 * Math.min(1, (45 - Math.abs(u.x)) / 12);
      s.visible = m.opacity > 0.01;
      s.position.set(focus.x + u.x, focus.y + 2.2, focus.z + u.z);
    });

    this.shade.visible = weather === "cloudy";
    if (this.shade.visible) {
      for (let i = 0; i < 7; i++) {
        const x = ((i * 29 + time * 2.6) % 130) - 65;
        const z = ((i * 47) % 100) - 50;
        this.dummy.position.set(focus.x + x, focus.y + 0.6, focus.z + z);
        this.dummy.rotation.set(0, i, 0);
        this.dummy.scale.set(26 + (i % 3) * 9, 1, 18 + (i % 2) * 8);
        this.dummy.updateMatrix();
        this.shade.setMatrixAt(i, this.dummy.matrix);
      }
      this.shade.instanceMatrix.needsUpdate = true;
    }
  }

  private updateLeaves(dt: number, weather: WeatherId, focus: THREE.Vector3, time: number) {
    const count = weather === "storm" ? LEAVES : weather === "cloudy" ? 80 : weather === "clear" ? 26 : 0;
    const wind = weather === "storm" ? 9 : weather === "cloudy" ? 2.2 : 0.8;
    this.leafMeshes.forEach((m) => (m.visible = count > 0));
    if (!count) return;
    this.leaves.forEach((l, i) => {
      // лист лежит на земле, потом его снова подхватывает ветер
      if (l.rest > 0) {
        l.rest -= dt * (weather === "storm" ? 4 : 1);
        if (l.rest <= 0) l.y = 6 + Math.random() * 6;
      } else {
        const sway = Math.sin(time * 2.3 + l.phase);
        l.x += (wind * (0.7 + (i % 5) * 0.12) + sway * 1.3) * dt;
        l.z += (wind * 0.3 + Math.cos(time * 1.7 + l.phase) * 0.9) * dt;
        l.y -= (0.9 + Math.abs(sway) * 0.6 - (weather === "storm" ? Math.max(0, Math.sin(time * 1.4 + l.phase * 2)) * 2.4 : 0)) * dt;
        if (l.y <= 0.1) {
          l.y = 0.1;
          l.rest = 1.5 + Math.random() * 3;
        }
      }
      // держим листья в окне вокруг камеры (в мировых координатах, они не «едут» с машиной)
      l.x = focus.x + ((((l.x - focus.x + R) % (R * 2)) + R * 2) % (R * 2)) - R;
      l.z = focus.z + ((((l.z - focus.z + R) % (R * 2)) + R * 2) % (R * 2)) - R;
      const ground = height(l.x, l.z) + 0.26;
      this.dummy.position.set(l.x, ground + l.y - 0.1, l.z);
      if (l.rest > 0) this.dummy.rotation.set(-Math.PI / 2, 0, l.phase);
      else this.dummy.rotation.set(-1.1 + Math.sin(time * 3 + l.phase) * 0.9, l.phase + time * l.spin * 0.5, Math.sin(time * 2.3 + l.phase) * 0.8);
      this.dummy.scale.setScalar(i < count && !isWater(l.x, l.z) ? l.size : 0);
      this.dummy.updateMatrix();
      this.leafMeshes[i % 2].setMatrixAt(i >> 1, this.dummy.matrix);
    });
    this.leafMeshes.forEach((m) => (m.instanceMatrix.needsUpdate = true));
  }
}
