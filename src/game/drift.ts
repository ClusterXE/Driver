// Дым и жжёная резина от дрифта: мягкие клубы из-под задних колёс.
import * as THREE from "three";

const COUNT = 260;

function puffTexture() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  const g = cv.getContext("2d")!;
  for (let i = 0; i < 14; i++) {
    const x = 32 + Math.cos(i * 2.4) * (i % 5) * 3.2;
    const y = 32 + Math.sin(i * 2.4) * (i % 5) * 3.2;
    const grad = g.createRadialGradient(x, y, 0, x, y, 17);
    grad.addColorStop(0, "rgba(255,255,255,0.34)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(cv);
}

export class DriftSmoke {
  private items: { s: THREE.Sprite; life: number; max: number; v: THREE.Vector3; size: number }[] = [];
  private next = 0;

  constructor(scene: THREE.Scene) {
    const map = puffTexture();
    for (let i = 0; i < COUNT; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false;
      scene.add(s);
      this.items.push({ s, life: 0, max: 1, v: new THREE.Vector3(), size: 1 });
    }
  }

  emit(x: number, y: number, z: number, color: number, vx = 0, vz = 0) {
    const p = this.items[this.next++ % COUNT];
    p.max = p.life = 1.1 + Math.random() * 0.8;
    p.size = 0.9 + Math.random() * 0.7;
    p.s.position.set(x + (Math.random() - 0.5) * 0.5, y, z + (Math.random() - 0.5) * 0.5);
    p.v.set(vx * 0.12 + (Math.random() - 0.5) * 1.6, 0.6 + Math.random(), vz * 0.12 + (Math.random() - 0.5) * 1.6);
    p.s.material.color.setHex(color);
    p.s.material.rotation = Math.random() * 6;
    p.s.visible = true;
  }

  update(dt: number) {
    for (const p of this.items) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.s.visible = false;
        continue;
      }
      const k = 1 - p.life / p.max;
      p.s.position.addScaledVector(p.v, dt);
      p.v.multiplyScalar(1 - dt * 1.1);
      p.s.scale.setScalar(p.size * (1 + k * 3.4));
      p.s.material.opacity = Math.min(1, k * 8) * (1 - k) * 0.85;
      p.s.material.rotation += dt * 0.6;
    }
  }
}
