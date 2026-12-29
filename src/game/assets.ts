// Модели: KayKit City Builder Bits (CC0) + CityVale Free Starter Pack.
// Всё приводится к одному формату (позиция, нормаль, цвет, uv, слой текстуры),
// поэтому весь город рисуется одним материалом с массивом текстур.
import * as THREE from "three";
import kayRaw from "../assets/models.json";
import atlasUrl from "../assets/citybits_texture.png";
import cvRaw from "../assets/cityvale.json";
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
