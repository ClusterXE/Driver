// Упаковывает модели KayKit City Builder Bits (CC0) в один компактный JSON.
// Использование: node scripts/pack-assets.mjs <путь к .../Assets/gltf>
import fs from "node:fs";
import path from "node:path";

const dir = process.argv[2];
const names = [
  "base", "bench", "box_A", "box_B", "bush", "dumpster", "firehydrant", "streetlight",
  "trafficlight_A", "trafficlight_B", "trafficlight_C", "trash_A", "trash_B", "watertower",
  "road_straight", "road_straight_crossing", "road_junction", "road_tsplit", "road_corner", "road_corner_curved",
  "car_taxi", "car_sedan", "car_hatchback", "car_police", "car_stationwagon",
  ..."ABCDEFGH".split("").map((l) => "building_" + l),
];
const SIZE = { 5126: 4, 5123: 2, 5125: 4 };
const out = {};
for (const name of names) {
  const g = JSON.parse(fs.readFileSync(path.join(dir, name + ".gltf")));
  const bin = fs.readFileSync(path.join(dir, g.buffers[0].uri));
  const read = (i) => {
    const a = g.accessors[i];
    const v = g.bufferViews[a.bufferView];
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const start = (v.byteOffset || 0) + (a.byteOffset || 0);
    const stride = v.byteStride || n * SIZE[a.componentType];
    const res = [];
    for (let k = 0; k < a.count; k++)
      for (let c = 0; c < n; c++) {
        const o = start + k * stride + c * SIZE[a.componentType];
        res.push(a.componentType === 5126 ? bin.readFloatLE(o) : a.componentType === 5123 ? bin.readUInt16LE(o) : bin.readUInt32LE(o));
      }
    return res;
  };
  const b64 = (Type, arr) => Buffer.from(new Type(arr).buffer).toString("base64");
  out[name] = g.nodes
    .filter((n) => n.mesh != null)
    .map((n) => {
      const p = g.meshes[n.mesh].primitives[0];
      return {
        n: n.name,
        t: n.translation || [0, 0, 0],
        p: b64(Float32Array, read(p.attributes.POSITION)),
        nr: b64(Float32Array, read(p.attributes.NORMAL)),
        uv: b64(Float32Array, read(p.attributes.TEXCOORD_0)),
        i: b64(Uint16Array, read(p.indices)),
      };
    });
}
fs.writeFileSync("src/assets/models.json", JSON.stringify(out));
fs.copyFileSync(path.join(dir, "citybits_texture.png"), "src/assets/citybits_texture.png");
