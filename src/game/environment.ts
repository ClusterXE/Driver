// Время суток, погода и то, как она меняет город.
import * as THREE from "three";
import { uniforms } from "./assets";
import type { City } from "./city";
import { WeatherFx } from "./weatherFx";
import type { WeatherId } from "./economy";
import { EDGES, height, isWater, lightState, pointOn, rng } from "./map";

const KEYS: { h: number; sky: number; sun: number; sunI: number; amb: number; ambI: number }[] = [
  { h: 0, sky: 0x18224a, sun: 0x9db4ff, sunI: 0.6, amb: 0x7486cc, ambI: 1.6 },
  { h: 5, sky: 0x252e5c, sun: 0x9db4ff, sunI: 0.6, amb: 0x7a8acc, ambI: 1.6 },
  { h: 6.5, sky: 0xf2a878, sun: 0xffb070, sunI: 1.7, amb: 0xd6c2d4, ambI: 1.5 },
  { h: 9, sky: 0x9fd4f5, sun: 0xfff1d6, sunI: 2.5, amb: 0xe6f0ff, ambI: 1.7 },
  { h: 16, sky: 0x9fd4f5, sun: 0xfff1d6, sunI: 2.5, amb: 0xe6f0ff, ambI: 1.7 },
  { h: 19, sky: 0xf28b62, sun: 0xff8a4c, sunI: 1.7, amb: 0xd0b0cc, ambI: 1.5 },
  { h: 21, sky: 0x2a3366, sun: 0x9db4ff, sunI: 0.65, amb: 0x7a8acc, ambI: 1.6 },
  { h: 24, sky: 0x18224a, sun: 0x9db4ff, sunI: 0.6, amb: 0x7486cc, ambI: 1.6 },
];

const LAMP_ON = [0xff3030, 0xffc21a, 0x2dff7a];
const LAMP_OFF = [0x3a1414, 0x3a3014, 0x103a22];

/** антураж спецзадания поверх обычных суток и погоды */
export interface Mood {
  sky: number;
  sun: number;
  sunI: number;
  amb: number;
  ambI: number;
  fog: number;
  storm: boolean;
  rain: boolean;
}

export class Environment {
  mood: Mood | null = null;
  private moodK = 0;
  private lastMood: Mood | null = null;
  sun = new THREE.DirectionalLight(0xffffff, 2);
  amb = new THREE.HemisphereLight(0xffffff, 0x667755, 1);
  fog = new THREE.Fog(0x9fd4f5, 400, 900);
  night = 0;
  wet = 0;
  snowCover = 0;
  private fx: WeatherFx;
  private puddles: THREE.Group = new THREE.Group();
  private puddleMat = new THREE.MeshPhongMaterial({ color: 0x6f95b5, specular: 0xffffff, shininess: 90, transparent: true, opacity: 0, depthWrite: false });
  private ripples: THREE.InstancedMesh;
  private rippleAt: { x: number; y: number; z: number; r: number }[] = [];
  private drops: THREE.InstancedMesh;
  private gray = new THREE.Color(0x7d8896);
  private sky = new THREE.Color();
  private tmp = new THREE.Color();
  private dummy = new THREE.Object3D();
  private tmpDir = new THREE.Vector3();
  private tmpRight = new THREE.Vector3();
  private tmpUp = new THREE.Vector3();
  private tmpAt = new THREE.Vector3();
  private flash = 0;
  private nextFlash = 5;
  private fogK = 0;
  private cloudK = 0;
  private scene: THREE.Scene;
  private city: City;

  constructor(scene: THREE.Scene, city: City) {
    this.scene = scene;
    this.city = city;
    scene.background = new THREE.Color(0x9fd4f5);
    scene.fog = this.fog;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -70;
    c.right = c.top = 70;
    c.near = 1;
    c.far = 280;
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.12;
    scene.add(this.sun, this.sun.target, this.amb);

    this.fx = new WeatherFx(scene);

    // лужи на дорогах и фонтаны
    const rand = rng(777);
    const circle = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
    const pud = new THREE.InstancedMesh(circle, this.puddleMat, 520);
    for (let i = 0; i < 520; i++) {
      const e = EDGES[Math.floor(rand() * EDGES.length)];
      const p = pointOn(e, rand() * e.len);
      const o = (rand() - 0.5) * 9;
      const x = p.x - p.dz * o;
      const z = p.z + p.dx * o;
      const y = isWater(x, z) ? -9 : height(x, z) + 0.05;
      const r = 0.5 + rand() * 1.3;
      this.dummy.position.set(x, y, z);
      this.dummy.rotation.set(0, rand() * 6, 0);
      this.dummy.scale.set(r * 1.5, 1, r * 0.8);
      this.dummy.updateMatrix();
      pud.setMatrixAt(i, this.dummy.matrix);
      this.rippleAt.push({ x, y: y + 0.02, z, r });
    }
    pud.frustumCulled = false;
    this.puddles.add(pud);
    this.ripples = new THREE.InstancedMesh(
      new THREE.RingGeometry(0.85, 1, 18).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xdcefff, transparent: true, opacity: 0.45, depthWrite: false }),
      520,
    );
    this.ripples.frustumCulled = false;
    this.puddles.add(this.ripples);
    scene.add(this.puddles);

    this.drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0xbfe9ff }), Math.max(1, city.fountains.length * 30));
    this.drops.frustumCulled = false;
    scene.add(this.drops);
  }

  update(dt: number, hour: number, weather: WeatherId, focus: THREE.Vector3, camDist: number, time: number, onThunder: () => void) {
    let k = 0;
    while (KEYS[k + 1].h < hour) k++;
    const a = KEYS[k];
    const b = KEYS[k + 1];
    const t = (hour - a.h) / (b.h - a.h || 1);
    const lerp = (x: number, y: number) => x + (y - x) * t;
    const ease = (cur: number, to: number, rate = 0.5) => cur + (to - cur) * Math.min(1, dt * rate);

    this.moodK = ease(this.moodK, this.mood ? 1 : 0, 1.2);
    if (this.mood) this.lastMood = this.mood;
    const md = this.moodK > 0.01 ? this.lastMood : null;
    const mk = this.moodK;
    const raining = weather === "rain" || weather === "storm" || !!this.mood?.rain;
    this.cloudK = ease(this.cloudK, { clear: 0, cloudy: 0.45, rain: 0.65, storm: 0.85, fog: 0.5, snow: 0.45 }[weather]);
    this.fogK = ease(this.fogK, { clear: 0, cloudy: 0, rain: 0.25, storm: 0.35, fog: 1, snow: 0.3 }[weather]);
    this.wet = ease(this.wet, raining ? 1 : 0, 0.3);
    this.snowCover = ease(this.snowCover, weather === "snow" ? 1 : 0, 0.22);

    const sunI = lerp(a.sunI, b.sunI);
    this.night = THREE.MathUtils.clamp((1.6 - sunI) / 1.0, 0, 1);

    this.sky.set(a.sky).lerp(this.tmp.set(b.sky), t);
    this.sky.lerp(this.tmp.copy(this.gray).multiplyScalar(1 - this.night * 0.75), this.cloudK);
    if (md) {
      this.sky.lerp(this.tmp.set(md.sky), mk);
      this.night = Math.max(this.night, md.sunI < 1 ? mk * 0.85 : 0);
    }
    (this.scene.background as THREE.Color).copy(this.sky);
    this.fog.color.copy(this.sky);
    const fk = md ? Math.max(this.fogK, md.fog * mk) : this.fogK;
    this.fog.near = camDist + 160 - 175 * fk;
    this.fog.far = camDist + 420 - 360 * fk;

    this.nextFlash -= dt;
    if ((weather === "storm" || this.mood?.storm) && this.nextFlash <= 0) {
      this.flash = 0.35;
      this.nextFlash = this.mood ? 1.5 + Math.random() * 3 : 5 + Math.random() * 10;
      onThunder();
    }
    this.flash = Math.max(0, this.flash - dt);
    const flashI = this.flash > 0.25 || (this.flash > 0.05 && this.flash < 0.15) ? 3 : 0;

    this.sun.color.set(a.sun).lerp(this.tmp.set(b.sun), t);
    this.sun.intensity = sunI * (1 - this.cloudK * 0.55);
    this.amb.color.set(a.amb).lerp(this.tmp.set(b.amb), t);
    this.amb.intensity = lerp(a.ambI, b.ambI) * (1 + this.cloudK * 0.15) + flashI;
    if (md) {
      this.sun.color.lerp(this.tmp.set(md.sun), mk);
      this.sun.intensity += (md.sunI - this.sun.intensity) * mk;
      this.amb.color.lerp(this.tmp.set(md.amb), mk);
      this.amb.intensity += (md.ambI + flashI - this.amb.intensity) * mk;
    }
    const ang = ((hour - 6) / 12) * Math.PI;
    const sx = hour > 6 && hour < 18 ? Math.cos(ang) * 60 : 25;
    // Тень привязана к сетке своих пикселей и к дискретному положению солнца:
    // без этого кромки крыш дрожат, пока камера и солнце движутся.
    const texel = 140 / this.sun.shadow.mapSize.x;
    const dir = this.tmpDir.set(Math.round(sx / 4) * 4, 80, 35).normalize();
    const right = this.tmpRight.set(0, 1, 0).cross(dir).normalize();
    const up = this.tmpUp.copy(dir).cross(right);
    const at = this.tmpAt.set(0, 0, 0)
      .addScaledVector(right, Math.round(focus.dot(right) / texel) * texel)
      .addScaledVector(up, Math.round(focus.dot(up) / texel) * texel)
      .addScaledVector(dir, focus.dot(dir));
    this.sun.position.copy(at).addScaledVector(dir, 95);
    this.sun.target.position.copy(at);

    // общие параметры материала города
    uniforms.uNight.value = Math.max(this.night, weather === "fog" || weather === "storm" ? 0.6 : 0);
    uniforms.uWet.value = this.wet;
    uniforms.uSnow.value = this.snowCover;
    uniforms.uWind.value = weather === "storm" ? 0.55 : weather === "rain" ? 0.18 : weather === "snow" ? 0.06 : 0.04;
    uniforms.uTime.value = time;

    this.city.lampPool.opacity = this.night * (0.42 + this.wet * 0.18);
    this.city.snowProps.visible = this.snowCover > 0.35;

    // лужи
    this.puddleMat.opacity = this.wet * (0.6 - this.night * 0.3);
    this.puddles.visible = this.wet > 0.05;
    this.ripples.visible = raining;
    if (this.puddles.visible && raining) {
      this.rippleAt.forEach((p, i) => {
        const q = (time * 1.4 + i * 0.37) % 1;
        this.dummy.position.set(p.x + Math.sin(i * 7) * 0.5, p.y, p.z + Math.cos(i * 3) * 0.3);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(Math.max(0.01, q * p.r * 0.7));
        this.dummy.updateMatrix();
        this.ripples.setMatrixAt(i, this.dummy.matrix);
      });
      this.ripples.instanceMatrix.needsUpdate = true;
    }

    // фонтаны замерзают зимой
    this.drops.visible = weather !== "snow" && this.city.fountains.length > 0;
    if (this.drops.visible) {
      let n = 0;
      for (const f of this.city.fountains)
        for (let i = 0; i < 30; i++) {
          const q = (time * 0.9 + i / 30) % 1;
          const d = (i % 10) * 0.628;
          this.dummy.position.set(f.x + Math.cos(d) * q * 2.4, 2.6 + q * 3 - q * q * 5, f.z + Math.sin(d) * q * 2.4);
          this.dummy.scale.setScalar(1);
          this.dummy.updateMatrix();
          this.drops.setMatrixAt(n++, this.dummy.matrix);
        }
      this.drops.instanceMatrix.needsUpdate = true;
    }

    // светофоры
    const { lamps, strips, info } = this.city.signals;
    info.forEach((l, i) => {
      const s = lightState(time, l.node, l.alongX).s;
      const on = s === "r" ? 0 : s === "y" ? 1 : 2;
      for (let q = 0; q < 3; q++) lamps.setColorAt(i * 3 + q, this.tmp.set(q === on ? LAMP_ON[q] : LAMP_OFF[q]));
      strips.setColorAt(i, this.tmp.set(LAMP_ON[on]));
    });
    lamps.instanceColor!.needsUpdate = true;
    strips.instanceColor!.needsUpdate = true;

    this.fx.update(dt, weather, focus, time, raining, this.wet, this.fogK);
  }
}
