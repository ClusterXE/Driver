// Модели: KayKit City Builder Bits (CC0) + CityVale Free Starter Pack.
// Всё приводится к одному формату (позиция, нормаль, цвет, uv, слой текстуры),
// поэтому весь город рисуется одним материалом с массивом текстур.
import * as THREE from "three";
import kayRaw from "../assets/models.json";
import atlasUrl from "../assets/citybits_texture.png";
import cvRaw from "../assets/cityvale.json";
import natureRaw from "../assets/nature.json";
import texUrl from "../assets/textures.webp";

export interface Model {
  solid?: THREE.BufferGeometry;
  card?: THREE.BufferGeometry;
  box: THREE.Box3;
}

export interface Part {
  name: string;
  offset: THREE.Vector3;
  geo: THREE.BufferGeometry;
}

export interface Uniforms {
  uTex: { value: THREE.DataArrayTexture };
  uNight: { value: number };
  uSnow: { value: number };
  uWet: { value: number };
  uWind: { value: number };
  uTime: { value: number };
  uCar: { value: THREE.Vector4 }; // экранные x, y, глубина, радиус
  uCarY: { value: number };
}

export const GROUND = cvRaw.ground as Record<
  "asphalt" | "sidewalk" | "grass" | "cobble" | "gravel" | "concrete" | "soil" | "brick" | "stone" | "wood",
  number
>;
export const NO_TEX = 63;

export const uniforms: Uniforms = {
  uTex: { value: null as unknown as THREE.DataArrayTexture },
  uNight: { value: 0 },
  uSnow: { value: 0 },
  uWet: { value: 0 },
  uWind: { value: 0.03 },
  uTime: { value: 0 },
  uCar: { value: new THREE.Vector4(0, 0, 0, 100) },
  uCarY: { value: 0 },
};

function buf(s: string): ArrayBuffer {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}

function image(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = url;
  });
}

function pixels(im: HTMLImageElement) {
  const c = document.createElement("canvas");
  c.width = im.width;
  c.height = im.height;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(im, 0, 0);
  return g.getImageData(0, 0, im.width, im.height);
}

const LIN = new Float32Array(256).map((_, i) => {
  const v = i / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
});

const models = new Map<string, Model>();
const parts = new Map<string, Part[]>();

interface KayPart {
  n: string;
  t: number[];
  p: string;
  nr: string;
  uv: string;
  i: string;
}
interface CvPart {
  p: string;
  n: string;
  uv: string;
  c: string;
  l: string;
  i: string;
  big: boolean;
}

function geometry(pos: Float32Array, nrm: Float32Array, col: Float32Array, uv: Float32Array, layer: Float32Array, idx: Uint16Array | Uint32Array) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("aUv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("aLayer", new THREE.BufferAttribute(layer, 1));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}

function loadKay(atlas: ImageData) {
  for (const [name, list] of Object.entries(kayRaw as unknown as Record<string, KayPart[]>)) {
    parts.set(
      name,
      list.map((r) => {
        const uv = new Float32Array(buf(r.uv));
        const pos = new Float32Array(buf(r.p));
        const count = pos.length / 3;
        const col = new Float32Array(count * 3);
        for (let k = 0; k < count; k++) {
          const x = Math.min(atlas.width - 1, Math.max(0, Math.floor((((uv[k * 2] % 1) + 1) % 1) * atlas.width)));
          const y = Math.min(atlas.height - 1, Math.max(0, Math.floor((((uv[k * 2 + 1] % 1) + 1) % 1) * atlas.height)));
          const o = (y * atlas.width + x) * 4;
          for (let c = 0; c < 3; c++) col[k * 3 + c] = LIN[atlas.data[o + c]];
        }
        const geo = geometry(pos, new Float32Array(buf(r.nr)), col, uv, new Float32Array(count).fill(NO_TEX), new Uint16Array(buf(r.i)));
        return { name: r.n, offset: new THREE.Vector3(r.t[0], r.t[1], r.t[2]), geo };
      }),
    );
  }
}

interface NatPart {
  p: string;
  i: string;
  m: string;
  c: number[][];
}
/** Природа Quaternius: индексы + цвет на треугольник, нормали плоские */
function loadNature() {
  for (const [name, r] of Object.entries(natureRaw as unknown as Record<string, NatPart>)) {
    const P = new Int16Array(buf(r.p));
    const I = new Uint16Array(buf(r.i));
    const M = new Uint8Array(buf(r.m));
    const n = I.length;
    const pos = new Float32Array(n * 3);
    const nrm = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    for (let k = 0; k < n; k++) {
      for (let c = 0; c < 3; c++) pos[k * 3 + c] = P[I[k] * 3 + c] / 1000;
      col.set(r.c[M[Math.floor(k / 3)]], k * 3);
    }
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    for (let t = 0; t < n; t += 3) {
      a.fromArray(pos, t * 3);
      b.fromArray(pos, t * 3 + 3).sub(a);
      c.fromArray(pos, t * 3 + 6).sub(a);
      b.cross(c).normalize();
      for (let k = 0; k < 3; k++) b.toArray(nrm, (t + k) * 3);
    }
    const idx = n > 65535 ? new Uint32Array(n) : new Uint16Array(n);
    for (let k = 0; k < n; k++) idx[k] = k;
    const geo = geometry(pos, nrm, col, new Float32Array(n * 2), new Float32Array(n).fill(NO_TEX), idx);
    geo.computeBoundingBox();
    models.set("nat_" + name, { solid: geo, box: geo.boundingBox!.clone() });
  }
}

function loadCityVale() {
  const raw = (cvRaw as unknown as { models: Record<string, Record<string, CvPart>> }).models;
  for (const [name, m] of Object.entries(raw)) {
    const out: Model = { box: new THREE.Box3() };
    for (const kind of ["solid", "card"] as const) {
      const r = m[kind];
      if (!r) continue;
      const P = new Int16Array(buf(r.p));
      const N = new Int8Array(buf(r.n));
      const U = new Int16Array(buf(r.uv));
      const C = new Uint8Array(buf(r.c));
      const L = new Uint8Array(buf(r.l));
      const count = L.length;
      const geo = geometry(
        Float32Array.from(P, (v) => v / 1000),
        Float32Array.from(N, (v) => v / 127),
        Float32Array.from(C, (v) => LIN[v]),
        Float32Array.from(U, (v) => v / 1024),
        Float32Array.from({ length: count }, (_, k) => L[k]),
        r.big ? new Uint32Array(buf(r.i)) : new Uint16Array(buf(r.i)),
      );
      geo.computeBoundingBox();
      out.box.union(geo.boundingBox!);
      out[kind] = geo;
    }
    models.set(name, out);
  }
}

/** Модель из любого набора; KayKit-части склеиваются в одну геометрию */
export function model(name: string): Model {
  let m = models.get(name);
  if (m) return m;
  const list = parts.get(name);
  if (!list) throw new Error("Нет модели " + name);
  const pos: number[] = [];
  const nrm: number[] = [];
  const col: number[] = [];
  const uv: number[] = [];
  const lay: number[] = [];
  const idx: number[] = [];
  for (const p of list) {
    const start = pos.length / 3;
    const P = p.geo.getAttribute("position");
    for (let k = 0; k < P.count; k++) pos.push(P.getX(k) + p.offset.x, P.getY(k) + p.offset.y, P.getZ(k) + p.offset.z);
    nrm.push(...(p.geo.getAttribute("normal").array as Float32Array));
    col.push(...(p.geo.getAttribute("color").array as Float32Array));
    uv.push(...(p.geo.getAttribute("aUv").array as Float32Array));
    lay.push(...(p.geo.getAttribute("aLayer").array as Float32Array));
    for (const i of p.geo.index!.array) idx.push(i + start);
  }
  const geo = geometry(
    new Float32Array(pos), new Float32Array(nrm), new Float32Array(col), new Float32Array(uv), new Float32Array(lay),
    new Uint32Array(idx),
  );
  geo.computeBoundingBox();
  m = { solid: geo, box: geo.boundingBox!.clone() };
  models.set(name, m);
  return m;
}

export const isKay = (name: string) => parts.has(name);

export async function loadAssets(): Promise<void> {
  if (uniforms.uTex.value) return;
  const [atlas, strip] = await Promise.all([image(atlasUrl), image(texUrl)]);
  loadKay(pixels(atlas));
  loadCityVale();
  loadNature();
  const data = pixels(strip);
  const size = cvRaw.tex;
  const tex = new THREE.DataArrayTexture(new Uint8Array(data.data.buffer), size, size, cvRaw.layers);
  tex.format = THREE.RGBAFormat;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  uniforms.uTex.value = tex;
}

const WIND_GLSL = `
  #ifdef CUTOUT
  {
    vec4 wp = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      wp = instanceMatrix * wp;
    #endif
    float amp = uWind * smoothstep(0.6, 4.0, position.y);
    transformed.x += sin(uTime * 2.3 + wp.x * 0.35 + wp.z * 0.2) * amp;
    transformed.z += cos(uTime * 1.7 + wp.z * 0.4) * amp * 0.7;
  }
  #endif`;

/** Общий материал города. xray — здания, заслоняющие машину, становятся сетчатыми */
export function cityMaterial(opts: { cutout?: boolean; xray?: boolean } = {}) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: opts.cutout ? THREE.DoubleSide : THREE.FrontSide });
  m.defines = {};
  if (opts.cutout) m.defines.CUTOUT = "";
  if (opts.xray) m.defines.XRAY = "";
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
        attribute vec2 aUv; attribute float aLayer;
        uniform float uWind; uniform float uTime;
        varying vec2 vTexUv; varying float vLayer; varying float vUp; varying float vWorldY;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        ${WIND_GLSL}
        vTexUv = aUv; vLayer = aLayer;
        {
          vec3 wn = normal; vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wn = mat3(instanceMatrix) * wn; wp = instanceMatrix * wp;
          #endif
          wn = normalize(mat3(modelMatrix) * wn);
          vUp = wn.y; vWorldY = (modelMatrix * wp).y;
        }`,
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
        uniform highp sampler2DArray uTex;
        uniform float uNight; uniform float uSnow; uniform float uWet; uniform vec4 uCar; uniform float uCarY;
        varying vec2 vTexUv; varying float vLayer; varying float vUp; varying float vWorldY;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float packedL = floor(vLayer + 0.5);
        float glowKind = floor(packedL / 64.0);
        float layer = packedL - glowKind * 64.0;
        if (layer < 62.5) {
          vec4 t = texture(uTex, vec3(vTexUv, layer));
          #ifdef CUTOUT
            if (t.a < 0.4) discard;
          #endif
          diffuseColor.rgb *= t.rgb;
        }
        #ifdef XRAY
        if (uCar.w > 0.0 && vWorldY > uCarY + 1.2 && gl_FragCoord.z < uCar.z) {
          float dScr = distance(gl_FragCoord.xy, uCar.xy);
          if (dScr < uCar.w) {
            float k = smoothstep(uCar.w * 0.65, uCar.w, dScr);
            vec2 q = mod(floor(gl_FragCoord.xy), 4.0);
            float n = (mod(q.x * 2.0 + q.y * 3.0, 4.0) * 4.0 + mod(q.x + q.y * 2.0, 4.0)) / 16.0;
            if (n >= k + 0.12) discard;
          }
        }
        #endif
        diffuseColor.rgb *= 1.0 - uWet * 0.3 * step(0.5, vUp);
        float snowK = uSnow * smoothstep(0.35, 0.8, abs(vUp));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.93), snowK * (vWorldY < 0.3 + uCarY * 0.0 ? 0.72 : 0.85));`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        if (glowKind > 0.5) totalEmissiveRadiance += diffuseColor.rgb * uNight * (glowKind < 1.5 ? 1.1 : 1.8);`,
      );
  };
  m.customProgramCacheKey = () => `city-${opts.cutout ? 1 : 0}-${opts.xray ? 1 : 0}`;
  return m;
}

/** Тени листвы — по форме листьев, а не квадратами */
export function cutoutDepth() {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTex = uniforms.uTex;
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aUv; attribute float aLayer; varying vec2 vTexUv; varying float vLayer;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvTexUv = aUv; vLayer = aLayer;");
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform highp sampler2DArray uTex; varying vec2 vTexUv; varying float vLayer;")
      .replace(
        "#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\n{ float l = mod(floor(vLayer + 0.5), 64.0); if (l < 62.5 && texture(uTex, vec3(vTexUv, l)).a < 0.4) discard; }",
      );
  };
  return m;
}

export interface CarMesh {
  group: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Object3D[];
  front: THREE.Object3D[];
}

export const CAR_SCALE = 4.6;

/** Собирает машину: кузов отдельно (для кренов), колёса KayKit — с рулёжкой. */
export function buildCar(name: string, material: THREE.Material): CarMesh {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const wheels: THREE.Object3D[] = [];
  const front: THREE.Object3D[] = [];
  if (name.startsWith("x_")) return buildCustom(name, group, body);
  const list = parts.get(name);
  if (!list) {
    // машины CityVale: в метрах, вытянуты вдоль X
    const geo = model(name).solid!;
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = true;
    // перед машины определяем по положению фар
    const L = geo.getAttribute("aLayer");
    const P = geo.getAttribute("position");
    let front_ = 0;
    for (let k = 0; k < L.count; k++) if (L.getX(k) >= 128) front_ += Math.sign(P.getX(k));
    mesh.rotation.y = front_ >= 0 ? -Math.PI / 2 : Math.PI / 2;
    mesh.scale.setScalar(name === "van" ? 0.95 : 1.05);
    body.add(mesh);
    return { group, body, wheels, front };
  }
  for (const part of list) {
    const mesh = new THREE.Mesh(part.geo, material);
    mesh.castShadow = true;
    mesh.scale.setScalar(CAR_SCALE);
    mesh.position.copy(part.offset).multiplyScalar(CAR_SCALE);
    mesh.position.y += 0.06 * CAR_SCALE;
    if (part.name.includes("wheel")) {
      const pivot = new THREE.Group();
      pivot.position.copy(mesh.position);
      mesh.position.set(0, 0, 0);
      pivot.add(mesh);
      group.add(pivot);
      wheels.push(mesh);
      if (part.name.includes("front")) front.push(pivot);
    } else body.add(mesh);
  }
  return { group, body, wheels, front };
}

const paint = new Map<number, THREE.MeshLambertMaterial>();
const lam = (c: number) => paint.get(c) ?? paint.set(c, new THREE.MeshLambertMaterial({ color: c })).get(c)!;

/** Уникальные машины гаража: собираются из простых форм, перед смотрит в +Z */
function buildCustom(name: string, group: THREE.Group, body: THREE.Group): CarMesh {
  const wheels: THREE.Object3D[] = [];
  const front: THREE.Object3D[] = [];
  const box = (c: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, m?: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m ?? lam(c));
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    body.add(mesh);
    return mesh;
  };
  const glass = 0x33475b;
  const wheel = (x: number, z: number, r: number, w: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, r, z);
    const spin = new THREE.Group();
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 16).rotateZ(Math.PI / 2), lam(0x14161b));
    const hub = new THREE.Mesh(new THREE.BoxGeometry(w + 0.04, r, r * 0.3), lam(0xcbd5e1));
    tyre.castShadow = true;
    spin.add(tyre, hub);
    pivot.add(spin);
    group.add(pivot);
    wheels.push(spin);
    if (z > 0) front.push(pivot);
  };
  const axles = (x: number, zf: number, zr: number, r: number, w = 0.36) => {
    for (const sx of [-x, x]) {
      wheel(sx, zf, r, w);
      wheel(sx, zr, r, w);
    }
  };
  const checker = (y: number, z: number) => {
    box(0xffd23b, 0, y, z, 0.9, 0.24, 0.34, new THREE.MeshBasicMaterial({ color: 0xffd23b }));
    for (let i = -2; i <= 2; i += 2) box(0x14161b, i * 0.16, y, z, 0.16, 0.12, 0.36);
  };
  if (name === "x_sport") {
    box(0xdc2626, 0, 0.62, 0, 2.05, 0.45, 4.2);
    box(0xdc2626, 0, 0.9, 1.35, 1.9, 0.18, 1.3);
    box(glass, 0, 1.08, -0.3, 1.6, 0.42, 1.7);
    box(0xdc2626, 0, 1.33, -0.45, 1.55, 0.1, 1.1);
    box(0xf8fafc, 0, 0.855, 0.3, 0.4, 0.02, 3.6);
    box(0x14161b, 0, 1.25, -2, 2.1, 0.1, 0.45);
    for (const x of [-0.7, 0.7]) box(0x14161b, x, 1.02, -2, 0.1, 0.4, 0.2);
    checker(1.5, -0.45);
    axles(1, 1.35, -1.35, 0.42, 0.45);
  } else if (name === "x_limo") {
    box(0x111318, 0, 0.75, 0, 1.95, 0.6, 6.2);
    box(glass, 0, 1.33, -0.35, 1.78, 0.55, 4);
    box(0x111318, 0, 1.68, -0.35, 1.84, 0.16, 4.1);
    for (const z of [-1.7, -0.6, 0.5]) box(0x111318, 0, 1.33, z, 1.82, 0.56, 0.16);
    box(0xd4af37, 0, 0.62, 0, 2, 0.08, 6.24);
    checker(1.88, 0);
    axles(0.95, 2.2, -2.2, 0.42);
  } else if (name === "x_monster") {
    box(0x7c3aed, 0, 2, 0, 2.2, 0.7, 4);
    box(glass, 0, 2.65, -0.4, 1.95, 0.6, 1.9);
    box(0x7c3aed, 0, 3.02, -0.4, 2, 0.14, 2);
    box(0x22c55e, 0, 2.05, 0, 2.24, 0.18, 4.04);
    box(0x334155, 0, 1.4, 0, 1.2, 0.35, 3.4);
    for (const x of [-0.6, 0.6]) box(0xcbd5e1, x, 3.0, -1.75, 0.18, 1.1, 0.18);
    checker(3.22, -0.4);
    axles(1.4, 1.5, -1.5, 0.95, 0.8);
  } else if (name === "x_retro") {
    box(0x5eead4, 0, 0.8, 0, 1.9, 0.6, 3.7);
    box(0xfef3c7, 0, 0.75, 1.7, 1.2, 0.5, 0.55);
    box(glass, 0, 1.38, -0.35, 1.7, 0.6, 1.9);
    box(0xfef3c7, 0, 1.78, -0.35, 1.75, 0.22, 1.9);
    box(0xfef3c7, 0, 1.94, -0.35, 1.4, 0.14, 1.5);
    for (const x of [-0.95, 0.95]) for (const z of [1.15, -1.15]) box(0x2dd4bf, x, 0.86, z, 0.28, 0.24, 1.15);
    box(0xcbd5e1, 0, 0.55, 2, 2, 0.14, 0.14);
    box(0x78350f, 0, 1.12, -1.6, 1.1, 0.35, 0.6);
    checker(2.14, -0.35);
    axles(0.95, 1.2, -1.2, 0.42);
  } else if (name === "x_pickup") {
    box(0xea580c, 0, 1, 0.1, 2.1, 0.55, 4.3);
    box(0xea580c, 0, 1.55, 1.55, 1.9, 0.5, 1.2);
    box(glass, 0, 1.75, 0.4, 1.9, 0.75, 1.3);
    box(0xea580c, 0, 2.18, 0.4, 2, 0.14, 1.35);
    for (const x of [-0.98, 0.98]) box(0xea580c, x, 1.5, -1.2, 0.14, 0.5, 1.8);
    box(0xea580c, 0, 1.5, -2.05, 2.1, 0.5, 0.14);
    box(0x78350f, 0.3, 1.5, -1.2, 0.8, 0.55, 0.8);
    box(0x14161b, 0, 0.9, 2.3, 2.1, 0.4, 0.2);
    checker(2.38, 0.4);
    axles(1.05, 1.45, -1.35, 0.6, 0.45);
  } else {
    // экто-кэб: белый универсал с протонной установкой на крыше
    box(0xf1f5f9, 0, 0.85, 0, 2, 0.7, 4.4);
    box(glass, 0, 1.47, -0.45, 1.85, 0.55, 3);
    box(0xf1f5f9, 0, 1.82, -0.45, 1.9, 0.16, 3.1);
    box(0xdc2626, 0, 0.85, 0, 2.04, 0.16, 4.44);
    for (const x of [-0.7, 0.7]) box(0xdc2626, x, 0.95, -2.2, 0.35, 0.8, 0.12);
    box(0x334155, 0, 2.05, -0.9, 1.3, 0.32, 1.5);
    box(0x22c55e, 0, 2.3, -1.1, 0.5, 0.3, 0.5, new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
    for (const x of [-0.45, 0.45]) box(0x94a3b8, x, 2.3, -0.3, 0.14, 0.14, 1.6);
    box(0x2563eb, -0.5, 2.05, 0.75, 0.45, 0.22, 0.3, new THREE.MeshBasicMaterial({ color: 0x3b82f6 }));
    box(0xef4444, 0.5, 2.05, 0.75, 0.45, 0.22, 0.3, new THREE.MeshBasicMaterial({ color: 0xef4444 }));
    checker(2.08, 0.75);
    axles(1, 1.5, -1.45, 0.45);
  }
  return { group, body, wheels, front };
}
