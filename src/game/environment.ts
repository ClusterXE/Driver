import * as THREE from "three";
import { lightState, ROAD_Y, type CityVisuals } from "./city";
import type { WeatherId } from "./economy";

const KEYS: { h: number; sky: number; sun: number; sunI: number; amb: number; ambI: number }[] = [
  { h: 0, sky: 0x18224a, sun: 0x9db4ff, sunI: 0.6, amb: 0x7486cc, ambI: 1.6 },
  { h: 5, sky: 0x252e5c, sun: 0x9db4ff, sunI: 0.6, amb: 0x7a8acc, ambI: 1.6 },
  { h: 6.5, sky: 0xf2a878, sun: 0xffb070, sunI: 1.7, amb: 0xd6c2d4, ambI: 1.5 },
  { h: 9, sky: 0x9fd4f5, sun: 0xfff1d6, sunI: 2.5, amb: 0xe6f0ff, ambI: 1.75 },
  { h: 16, sky: 0x9fd4f5, sun: 0xfff1d6, sunI: 2.5, amb: 0xe6f0ff, ambI: 1.75 },
  { h: 19, sky: 0xf28b62, sun: 0xff8a4c, sunI: 1.6, amb: 0xd0b0cc, ambI: 1.5 },
  { h: 21, sky: 0x2a3366, sun: 0x9db4ff, sunI: 0.65, amb: 0x7a8acc, ambI: 1.6 },
  { h: 24, sky: 0x18224a, sun: 0x9db4ff, sunI: 0.6, amb: 0x7486cc, ambI: 1.6 },
];

export class Environment {
  sun = new THREE.DirectionalLight(0xffffff, 2);
  amb = new THREE.HemisphereLight(0xffffff, 0x667755, 1);
  fog = new THREE.Fog(0x9fd4f5, 400, 900);
  night = 0;
  wet = 0;
  snowCover = 0;
  private rain: THREE.LineSegments;
  private snow: THREE.Points;
  private gray = new THREE.Color(0x7d8896);
  private sky = new THREE.Color();
  private flash = 0;
  private nextFlash = 5;
  private fogK = 0;
  private cloudK = 0;
  private scene: THREE.Scene;
  private city: CityVisuals;
  private lampColor = new THREE.Color();

  constructor(scene: THREE.Scene, city: CityVisuals) {
    this.scene = scene;
    this.city = city;
    scene.background = new THREE.Color(0x9fd4f5);
    scene.fog = this.fog;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera;
    c.left = c.bottom = -75;
    c.right = c.top = 75;
    c.near = 1;
    c.far = 260;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.05;
    scene.add(this.sun, this.sun.target, this.amb);

    const rp = new Float32Array(1400 * 6);
    for (let i = 0; i < 1400; i++) {
      const x = (Math.random() - 0.5) * 110;
      const y = Math.random() * 40;
      const z = (Math.random() - 0.5) * 110;
      rp.set([x, y, z, x + 0.15, y + 1.3, z + 0.1], i * 6);
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute("position", new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.55 }));
    const sp = new Float32Array(2200 * 3);
    for (let i = 0; i < 2200; i++) sp.set([(Math.random() - 0.5) * 110, Math.random() * 30, (Math.random() - 0.5) * 110], i * 3);
    const sg = new THREE.BufferGeometry();
    sg.setAttribute("position", new THREE.BufferAttribute(sp, 3));
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 3, sizeAttenuation: false }));
    this.rain.frustumCulled = this.snow.frustumCulled = false;
    this.rain.visible = this.snow.visible = false;
    scene.add(this.rain, this.snow);
  }

  update(dt: number, hour: number, weather: WeatherId, focus: THREE.Vector3, camDist: number, time: number, onThunder: () => void) {
    let k = 0;
    while (KEYS[k + 1].h < hour) k++;
    const a = KEYS[k];
    const b = KEYS[k + 1];
    const t = (hour - a.h) / (b.h - a.h || 1);
    const lerp = (x: number, y: number) => x + (y - x) * t;
    const ease = (cur: number, to: number, rate = 0.5) => cur + (to - cur) * Math.min(1, dt * rate);

    const raining = weather === "rain" || weather === "storm";
    this.cloudK = ease(this.cloudK, { clear: 0, cloudy: 0.45, rain: 0.65, storm: 0.85, fog: 0.5, snow: 0.45 }[weather]);
    this.fogK = ease(this.fogK, { clear: 0, cloudy: 0, rain: 0.25, storm: 0.35, fog: 1, snow: 0.35 }[weather]);
    this.wet = ease(this.wet, raining ? 1 : 0, 0.25);
    this.snowCover = ease(this.snowCover, weather === "snow" ? 1 : 0, 0.12);

    const sunI = lerp(a.sunI, b.sunI);
    this.night = THREE.MathUtils.clamp((1.6 - sunI) / 1.0, 0, 1);

    this.sky.set(a.sky).lerp(new THREE.Color(b.sky), t);
    this.sky.lerp(this.gray.clone().multiplyScalar(1 - this.night * 0.75), this.cloudK);
    (this.scene.background as THREE.Color).copy(this.sky);
    this.fog.color.copy(this.sky);
    // камера ортографическая — туман считается от дистанции до неё
    this.fog.near = camDist + 160 - 175 * this.fogK;
    this.fog.far = camDist + 420 - 370 * this.fogK;

    this.nextFlash -= dt;
    if (weather === "storm" && this.nextFlash <= 0) {
      this.flash = 0.35;
      this.nextFlash = 5 + Math.random() * 10;
      onThunder();
    }
    this.flash = Math.max(0, this.flash - dt);
    const flashI = this.flash > 0.25 || (this.flash > 0.05 && this.flash < 0.15) ? 3 : 0;

    this.sun.color.set(a.sun).lerp(new THREE.Color(b.sun), t);
    this.sun.intensity = sunI * (1 - this.cloudK * 0.55);
    this.amb.color.set(a.amb).lerp(new THREE.Color(b.amb), t);
    this.amb.intensity = lerp(a.ambI, b.ambI) * (1 + this.cloudK * 0.15) + flashI;
    const ang = ((hour - 6) / 12) * Math.PI;
    const sx = hour > 6 && hour < 18 ? Math.cos(ang) * 60 : 25;
    this.sun.position.set(focus.x + sx, 80, focus.z + 35);
    this.sun.target.position.copy(focus);

    // покрытие дорог: мокрое темнее, снег белее
    for (const m of this.city.groundMats) {
      m.color.setScalar(1 - this.wet * 0.28);
      m.emissive.setRGB(0.24, 0.26, 0.3).multiplyScalar(this.snowCover * (1 - this.night * 0.7));
    }
    this.city.lampGlow.opacity = this.night;
    this.city.lampPool.opacity = this.night * (0.42 + this.wet * 0.15);
    this.city.windowMat.opacity = this.night * 0.95;

    const { mesh, info } = this.city.lamps;
    info.forEach((l, i) => {
      const s = lightState(time, l.i, l.j, l.horizontal);
      this.lampColor.set(s === "g" ? 0x22ff77 : s === "y" ? 0xffd000 : 0xff2a2a);
      mesh.setColorAt(i, this.lampColor);
    });
    mesh.instanceColor!.needsUpdate = true;

    this.rain.visible = this.wet > 0.2 && raining;
    this.snow.visible = weather === "snow";
    if (this.rain.visible) {
      const p = this.rain.geometry.getAttribute("position") as THREE.BufferAttribute;
      const arr = p.array as Float32Array;
      const fall = dt * (weather === "storm" ? 55 : 40);
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= fall;
        arr[i + 4] -= fall;
        if (arr[i + 1] < 0) {
          arr[i + 1] += 40;
          arr[i + 4] += 40;
        }
      }
      p.needsUpdate = true;
      this.rain.position.set(focus.x, ROAD_Y, focus.z);
    }
    if (this.snow.visible) {
      const p = this.snow.geometry.getAttribute("position") as THREE.BufferAttribute;
      const arr = p.array as Float32Array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i] += Math.sin(time + i) * dt * 1.2;
        arr[i + 1] -= dt * 5;
        if (arr[i + 1] < 0) arr[i + 1] += 30;
      }
      p.needsUpdate = true;
      this.snow.position.set(focus.x, 0, focus.z);
    }
  }
}
