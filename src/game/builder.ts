// Сборщик статической геометрии: всё склеивается в чанки, модели рисуются инстансами.
import * as THREE from "three";
import { onCarriageway } from "./map";
import { NO_TEX, cityMaterial, cutoutDepth, isKay, model } from "./assets";

const CHUNK = 96;
const CLUTTER = /trash|dumpster|hydrant|mail|bench|bush|box_|picnic|flower|bike|birch|oak|pine|fence|wall/i;
export type RGB = [number, number, number];

const tmpColor = new THREE.Color();
export const rgb = (hex: number): RGB => {
  tmpColor.setHex(hex);
  return [tmpColor.r, tmpColor.g, tmpColor.b];
};

interface Buf {
  p: number[];
  n: number[];
  c: number[];
  uv: number[];
  l: number[];
  i: number[];
}

export type P3 = [number, number, number];

export class Builder {
  private chunks = new Map<string, Buf>();
  private inst = new Map<string, { name: string; m: THREE.Matrix4[]; tint: number[] }>();
  private dummy = new THREE.Object3D();
  private boxes = 0;

  private buf(x: number, z: number, ground: boolean) {
    const k = `${ground ? "g" : "s"}|${Math.floor(x / CHUNK)}|${Math.floor(z / CHUNK)}`;
    let b = this.chunks.get(k);
    if (!b) this.chunks.set(k, (b = { p: [], n: [], c: [], uv: [], l: [], i: [] }));
    return b;
  }

  /** Четырёхугольник против часовой стрелки (если смотреть с лицевой стороны) */
  quad(a: P3, b: P3, c: P3, d: P3, color: RGB, layer = NO_TEX, ground = true, uvScale = 1 / 6) {
    const ux = c[0] - a[0], uy = c[1] - a[1], uz = c[2] - a[2];
    const vx = d[0] - b[0], vy = d[1] - b[1], vz = d[2] - b[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    const buf = this.buf((a[0] + c[0]) / 2, (a[2] + c[2]) / 2, ground);
    const s = buf.p.length / 3;
    for (const v of [a, b, c, d]) {
      buf.p.push(...v);
      buf.n.push(nx, ny, nz);
      buf.c.push(...color);
      if (Math.abs(ny) > 0.6) buf.uv.push(v[0] * uvScale, v[2] * uvScale);
      else buf.uv.push((v[0] + v[2]) * uvScale, -v[1] * uvScale);
      buf.l.push(layer);
    }
    buf.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }

  /** Горизонтальный прямоугольник */
  flat(x0: number, x1: number, z0: number, z1: number, y: number, color: RGB, layer = NO_TEX) {
    this.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], color, layer);
  }

  /** Параллелепипед с поворотом вокруг Y */
  box(cx: number, y0: number, cz: number, sx: number, sy: number, sz: number, color: RGB, layer = NO_TEX, rot = 0) {
    const co = Math.cos(rot);
    const si = Math.sin(rot);
    const p = (x: number, y: number, z: number): P3 => [cx + x * co + z * si, y, cz - x * si + z * co];
    // Соседние блоки крыш часто имеют совпадающие грани и «мерцают» (z-fighting):
    // даём каждому блоку чуть свой размер, чтобы плоскости никогда не совпадали.
    const eps = (this.boxes++ % 7) * 0.004;
    const hx = sx / 2 + eps;
    const hz = sz / 2 + eps;
    const y1 = y0 + sy + eps;
    const q = (a: P3, b: P3, c: P3, d: P3) => this.quad(a, b, c, d, color, layer, false, 1 / 3);
    q(p(-hx, y1, -hz), p(-hx, y1, hz), p(hx, y1, hz), p(hx, y1, -hz));
    q(p(-hx, y0, hz), p(hx, y0, hz), p(hx, y1, hz), p(-hx, y1, hz));
    q(p(hx, y0, -hz), p(-hx, y0, -hz), p(-hx, y1, -hz), p(hx, y1, -hz));
    q(p(hx, y0, hz), p(hx, y0, -hz), p(hx, y1, -hz), p(hx, y1, hz));
    q(p(-hx, y0, -hz), p(-hx, y0, hz), p(-hx, y1, hz), p(-hx, y1, -hz));
  }

  /** Конус / шатёр из n граней */
  cone(cx: number, y0: number, cz: number, r: number, h: number, n: number, color: RGB, alt?: RGB) {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2;
      const b = ((k + 1) / n) * Math.PI * 2;
      const col = alt && k % 2 ? alt : color;
      this.quad(
        [cx + Math.cos(a) * r, y0, cz + Math.sin(a) * r],
        [cx, y0 + h, cz],
        [cx, y0 + h, cz],
        [cx + Math.cos(b) * r, y0, cz + Math.sin(b) * r],
        col, NO_TEX, false,
      );
    }
  }

  /** Экземпляр модели. Для KayKit базовый масштаб 5, для CityVale 1 */
  place(name: string, x: number, y: number, z: number, rot = 0, scale = 1, sy = 1, tint = 0xffffff) {
    // мусорки, скамейки и прочая мелочь не должны оказываться на дорогах
    if (y < 7 && CLUTTER.test(name) && onCarriageway(x, z)) return;
    const base = isKay(name) ? 5 : 1;
    // то же для моделей: вплотную стоящие крыши не должны лежать в одной плоскости
    const eps = 1 + (this.boxes++ % 5) * 0.0012;
    this.dummy.position.set(x, y, z);
    this.dummy.rotation.set(0, rot, 0);
    this.dummy.scale.set(base * scale * eps, base * scale * sy * eps, base * scale * eps);
    this.dummy.updateMatrix();
    const k = `${name}|${Math.floor(x / CHUNK)}|${Math.floor(z / CHUNK)}`;
    let l = this.inst.get(k);
    if (!l) this.inst.set(k, (l = { name, m: [], tint: [] }));
    l.m.push(this.dummy.matrix.clone());
    l.tint.push(tint);
  }

  /** Габариты модели в плане после поворота */
  footprint(name: string, x: number, z: number, rot: number, scale = 1) {
    const b = model(name).box;
    const s = (isKay(name) ? 5 : 1) * scale;
    const co = Math.cos(rot);
    const si = Math.sin(rot);
    const out = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    for (const px of [b.min.x, b.max.x])
      for (const pz of [b.min.z, b.max.z]) {
        const wx = x + (px * co + pz * si) * s;
        const wz = z + (-px * si + pz * co) * s;
        out.x0 = Math.min(out.x0, wx);
        out.x1 = Math.max(out.x1, wx);
        out.z0 = Math.min(out.z0, wz);
        out.z1 = Math.max(out.z1, wz);
      }
    return out;
  }

  build(): THREE.Group {
    const group = new THREE.Group();
    const flat = cityMaterial();
    const solid = cityMaterial({ xray: true });
    const card = cityMaterial({ xray: true, cutout: true });
    const depth = cutoutDepth();
    for (const [key, b] of this.chunks) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(b.c, 3));
      g.setAttribute("aUv", new THREE.Float32BufferAttribute(b.uv, 2));
      g.setAttribute("aLayer", new THREE.Float32BufferAttribute(b.l, 1));
      g.setIndex(b.i);
      const ground = key[0] === "g";
      const mesh = new THREE.Mesh(g, ground ? flat : solid);
      mesh.receiveShadow = true;
      mesh.castShadow = !ground;
      group.add(mesh);
    }
    const color = new THREE.Color();
    for (const { name, m, tint } of this.inst.values()) {
      const md = model(name);
      for (const kind of ["solid", "card"] as const) {
        const geo = md[kind];
        if (!geo) continue;
        const mesh = new THREE.InstancedMesh(geo, kind === "solid" ? solid : card, m.length);
        m.forEach((mm, i) => {
          mesh.setMatrixAt(i, mm);
          mesh.setColorAt(i, color.setHex(tint[i]));
        });
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (kind === "card") mesh.customDepthMaterial = depth;
        mesh.computeBoundingSphere();
        group.add(mesh);
      }
    }
    group.traverse((o) => {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
    });
    return group;
  }
}
