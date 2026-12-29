import * as THREE from "three";
import raw from "../assets/models.json";
import textureUrl from "../assets/citybits_texture.png";

// Low-poly модели: KayKit City Builder Bits (CC0, www.kaylousberg.com)

interface RawPart {
  n: string;
  t: number[];
  p: string;
  nr: string;
  uv: string;
  i: string;
}

export interface Part {
  name: string;
  offset: THREE.Vector3;
  geo: THREE.BufferGeometry;
}

function buf(s: string): ArrayBuffer {
  const bin = atob(s);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}

const cache = new Map<string, Part[]>();

export function model(name: string): Part[] {
  let parts = cache.get(name);
  if (!parts) {
    const list = (raw as unknown as Record<string, RawPart[]>)[name];
    parts = list.map((r) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(buf(r.p)), 3));
      geo.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(buf(r.nr)), 3));
      geo.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(buf(r.uv)), 2));
      geo.setIndex(new THREE.BufferAttribute(new Uint16Array(buf(r.i)), 1));
      return { name: r.n, offset: new THREE.Vector3(r.t[0], r.t[1], r.t[2]), geo };
    });
    cache.set(name, parts);
  }
  return parts;
}

let tex: THREE.Texture | null = null;
export function atlas(): THREE.Texture {
  if (!tex) {
    tex = new THREE.TextureLoader().load(textureUrl);
    tex.flipY = false;
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

export interface CarMesh {
  group: THREE.Group;
  body: THREE.Group;
  wheels: THREE.Object3D[];
  front: THREE.Object3D[];
}

export const CAR_SCALE = 4.6;

/** Собирает машину: кузов отдельно (для кренов), колёса с рулёжкой. */
export function buildCar(name: string, material: THREE.Material): CarMesh {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const wheels: THREE.Object3D[] = [];
  const front: THREE.Object3D[] = [];
  for (const part of model(name)) {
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
