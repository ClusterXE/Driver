// Трамплины с кольцами, хлопушки, следы дрифта, дым и пламя нитро.
import * as THREE from "three";
import { height } from "./map";

export interface Ramp {
  x: number;
  z: number;
  dx: number;
  dz: number;
  ring: THREE.Group;
  cooldown: number;
}

export const RAMP_LEN = 6;
export const RAMP_H = 1.5;
const RAMP_HALF = 1.6;
const RING_AHEAD = 9;
export const RING_Y = 3.6;
export const RING_R = 2.8;

const CONFETTI = 600;
const SKIDS = 1400;
const PUFFS = 80;

export class Stunts {
  ramps: Ramp[] = [];
  private confetti: THREE.InstancedMesh;
  private bits: { p: THREE.Vector3; v: THREE.Vector3; life: number; spin: number }[] = [];
  private bitNext = 0;
  private skids: THREE.InstancedMesh;
  private skidNext = 0;
  private skidCount = 0;
  private smoke: THREE.InstancedMesh;
  private puffs: { p: THREE.Vector3; life: number }[] = [];
  private puffNext = 0;
  flames = new THREE.Group();
  private d = new THREE.Object3D();

  constructor(scene: THREE.Scene) {
    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.36, 0.22), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONFETTI);
    const col = new THREE.Color();
    for (let i = 0; i < CONFETTI; i++) {
      this.bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, spin: Math.random() * 6 });
      this.confetti.setColorAt(i, col.set([0xff3b7f, 0x3bd1ff, 0xffd23b, 0x7cff6b, 0xb76bff, 0xffffff][i % 6]));
      this.d.scale.setScalar(0);
      this.d.updateMatrix();
      this.confetti.setMatrixAt(i, this.d.matrix);
    }
    this.skids = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.3, 0.9).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x0b0b0d, transparent: true, opacity: 0.5, depthWrite: false }),
      SKIDS,
    );
    this.skids.count = 0;
    this.smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: 0xd9dde3, transparent: true, opacity: 0.35, depthWrite: false }), PUFFS);
    for (let i = 0; i < PUFFS; i++) {
      this.puffs.push({ p: new THREE.Vector3(), life: 0 });
      this.smoke.setMatrixAt(i, this.d.matrix);
    }
    this.confetti.frustumCulled = this.skids.frustumCulled = this.smoke.frustumCulled = false;
    scene.add(this.confetti, this.skids, this.smoke);

    const outer = new THREE.MeshBasicMaterial({ color: 0x2f7df6 });
    const inner = new THREE.MeshBasicMaterial({ color: 0xffd23b });
    for (const x of [-0.6, 0.6]) {
      const a = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.9, 8).rotateX(-Math.PI / 2), outer);
      const b = new THREE.Mesh(new THREE.ConeGeometry(0.15, 1.1, 8).rotateX(-Math.PI / 2), inner);
      a.position.set(x, 0.7, -3.1);
      b.position.set(x, 0.7, -2.8);
      this.flames.add(a, b);
    }
    this.flames.visible = false;

    // x, z начала трамплина и направление разгона
    for (const [x, z, dx] of [[-46, 176, 1], [-20, -180, -1], [14, -124, 1], [212, 0, 1], [500, 10, 1], [292, 112, 1], [372, 126, -1]]) this.addRamp(scene, x, z, dx, 0);
  }

  private addRamp(scene: THREE.Scene, x: number, z: number, dx: number, dz: number) {
    const g = new THREE.Group();
    const w = RAMP_HALF;
    const L = RAMP_LEN;
    const h = RAMP_H;
    const v = [
      // скат
      -w, 0, 0, w, h, L, w, 0, 0, -w, 0, 0, -w, h, L, w, h, L,
      // торец
      -w, 0, L, w, 0, L, w, h, L, -w, 0, L, w, h, L, -w, h, L,
      // бока
      -w, 0, 0, -w, 0, L, -w, h, L, w, 0, 0, w, h, L, w, 0, L,
    ];
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    geo.computeVertexNormals();
    const body = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: 0xf97316, side: THREE.DoubleSide }));
    body.castShadow = true;
    g.add(body);
    const stripe = new THREE.MeshBasicMaterial({ color: 0xfff7ed });
    for (let k = 1; k < 4; k++)
      for (const s of [-1, 1]) {
        const a = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, 0.28), stripe);
        a.position.set(s * 0.6, (h * k) / 4 + 0.05, (L * k) / 4);
        a.rotation.set(-Math.atan2(h, L), s * 0.5, 0, "YXZ");
        g.add(a);
      }
    g.position.set(x, height(x, z) + 0.18, z);
    g.rotation.y = Math.atan2(dx, dz);
    const ring = new THREE.Group();
    for (let k = 0; k < 12; k++) {
      const seg = new THREE.Mesh(new THREE.TorusGeometry(RING_R, 0.22, 8, 6, Math.PI / 6), new THREE.MeshBasicMaterial({ color: k % 2 ? 0xef4444 : 0xfacc15 }));
      seg.rotation.z = (k * Math.PI) / 6;
      ring.add(seg);
    }
    ring.position.set(0, RING_Y, L + RING_AHEAD);
    g.add(ring);
    scene.add(g);
    this.ramps.push({ x, z, dx, dz, ring, cooldown: 0 });
  }

  /** локальные координаты точки относительно трамплина */
  local(r: Ramp, x: number, z: number) {
    return { along: (x - r.x) * r.dx + (z - r.z) * r.dz, side: (x - r.x) * r.dz - (z - r.z) * r.dx };
  }

  /** трамплин, по скату которого сейчас едет машина */
  under(x: number, z: number) {
    for (const r of this.ramps) {
      const l = this.local(r, x, z);
      if (l.along >= 0 && l.along <= RAMP_LEN && Math.abs(l.side) < RAMP_HALF + 0.4) return { ramp: r, along: l.along };
    }
    return null;
  }

  /** пролёт сквозь кольцо: сравниваем положения до и после шага */
  ringHit(px: number, pz: number, x: number, z: number, y: number) {
    for (const r of this.ramps) {
      if (r.cooldown > 0) continue;
      const a = this.local(r, px, pz);
      const b = this.local(r, x, z);
      const at = RAMP_LEN + RING_AHEAD;
      if (a.along < at && b.along >= at && Math.abs(b.side) < RING_R && Math.abs(y + 0.8 - RING_Y) < RING_R) {
        r.cooldown = 8;
        return r;
      }
    }
    return null;
  }

  burst(x: number, y: number, z: number, n = 220) {
    for (let i = 0; i < n; i++) {
      const b = this.bits[this.bitNext++ % CONFETTI];
      b.p.set(x, y, z);
      const a = Math.random() * 6.28;
      const s = 3 + Math.random() * 9;
      b.v.set(Math.cos(a) * s, 3 + Math.random() * 10, Math.sin(a) * s);
      b.life = 2 + Math.random() * 1.5;
    }
  }

  skid(x: number, z: number, h: number, pair = true) {
    for (const s of pair ? [-0.8, 0.8] : [0]) {
      const back = pair ? 1.3 : 0;
      const px = x - Math.sin(h) * back + Math.cos(h) * s;
      const pz = z - Math.cos(h) * back - Math.sin(h) * s;
      this.d.position.set(px, height(px, pz) + 0.2, pz);
      this.d.rotation.set(0, h, 0);
      this.d.scale.setScalar(1);
      this.d.updateMatrix();
      this.skids.setMatrixAt(this.skidNext, this.d.matrix);
      this.skidNext = (this.skidNext + 1) % SKIDS;
      this.skidCount = Math.min(SKIDS, this.skidCount + 1);
    }
    this.skids.count = this.skidCount;
    this.skids.instanceMatrix.needsUpdate = true;
  }

  /** сплошная полоса резины между двумя положениями колеса */
  streak(ax: number, az: number, bx: number, bz: number) {
    const len = Math.hypot(bx - ax, bz - az);
    if (len < 0.05 || len > 3) return;
    const x = (ax + bx) / 2;
    const z = (az + bz) / 2;
    this.d.position.set(x, height(x, z) + 0.2, z);
    this.d.rotation.set(0, Math.atan2(bx - ax, bz - az), 0);
    this.d.scale.set(1, 1, (len + 0.06) / 0.9);
    this.d.updateMatrix();
    this.d.scale.setScalar(1);
    this.skids.setMatrixAt(this.skidNext, this.d.matrix);
    this.skidNext = (this.skidNext + 1) % SKIDS;
    this.skidCount = Math.min(SKIDS, this.skidCount + 1);
    this.skids.count = this.skidCount;
    this.skids.instanceMatrix.needsUpdate = true;
  }

  puff(x: number, y: number, z: number) {
    const p = this.puffs[this.puffNext++ % PUFFS];
    p.p.set(x + (Math.random() - 0.5), y, z + (Math.random() - 0.5));
    p.life = 0.9;
  }

  clear() {
    this.skidCount = this.skidNext = 0;
    this.skids.count = 0;
  }

  update(dt: number, time: number) {
    for (const r of this.ramps) {
      r.cooldown = Math.max(0, r.cooldown - dt);
      r.ring.scale.setScalar(1 + Math.sin(time * 4) * 0.03);
    }
    const d = this.d;
    for (let i = 0; i < CONFETTI; i++) {
      const b = this.bits[i];
      if (b.life <= 0) continue;
      b.life -= dt;
      b.v.y -= 9 * dt;
      b.v.multiplyScalar(1 - dt * 1.3);
      b.p.addScaledVector(b.v, dt);
      b.p.y = Math.max(height(b.p.x, b.p.z) + 0.2, b.p.y);
      d.position.copy(b.p);
      d.rotation.set(time * 7 + b.spin, b.spin, time * 5);
      d.scale.setScalar(b.life > 0 ? 1 : 0);
      d.updateMatrix();
      this.confetti.setMatrixAt(i, d.matrix);
    }
    this.confetti.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < PUFFS; i++) {
      const p = this.puffs[i];
      p.life = Math.max(0, p.life - dt);
      d.position.copy(p.p);
      d.position.y += (0.9 - p.life) * 1.2;
      d.rotation.set(0, i, 0);
      d.scale.setScalar(p.life > 0 ? 0.3 + (0.9 - p.life) * 1.1 : 0);
      d.updateMatrix();
      this.smoke.setMatrixAt(i, d.matrix);
    }
    this.smoke.instanceMatrix.needsUpdate = true;
    if (this.flames.visible) this.flames.children.forEach((c, i) => (c.scale.z = 0.75 + Math.sin(time * 40 + i * 2) * 0.3));
  }
}
