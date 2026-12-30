// Сжимает «Ultimate Nature Pack» (Quaternius, CC0) в src/assets/nature.json.
//
//   node scripts/convert-nature.mjs "assets-src/Ultimate Nature Pack by Quaternius/OBJ"
import fs from "node:fs";
import path from "node:path";

const dir = process.argv[2];
if (!dir) throw new Error("Укажите папку OBJ из пака Ultimate Nature Pack");

// имя файла -> высота в метрах игры
const LIST = {
  CommonTree_1: 5.6, CommonTree_2: 5.2, CommonTree_3: 4.8, CommonTree_4: 5.4,
  CommonTree_Autumn_1: 5.6, CommonTree_Autumn_2: 5.2, CommonTree_Snow_1: 5.4, CommonTree_Dead_2: 5,
  BirchTree_1: 6, BirchTree_2: 5.6, BirchTree_Autumn_1: 6, BirchTree_Dead_1: 5.5,
  PineTree_1: 6.4, PineTree_2: 5.6, PineTree_3: 6, PineTree_Snow_1: 6.2,
  Willow_1: 5.6, Willow_2: 5.2, Willow_Dead_1: 5,
  PalmTree_1: 6, PalmTree_2: 5.4,
  Bush_1: 1.2, Bush_2: 1.1, BushBerries_1: 1.2,
  Cactus_1: 2.4, Cactus_2: 2, CactusFlower_1: 1.4,
  Rock_1: 1.1, Rock_3: 1.5, Rock_5: 0.9, Rock_Moss_2: 1.6, Rock_Moss_4: 1.2,
  Grass: 0.6, Grass_2: 0.7, Flowers: 0.6, Plant_1: 0.7, Plant_3: 0.9,
  Corn_1: 2, Wheat: 1.1, Lilypad: 0.14, TreeStump_Moss: 0.7, WoodLog_Moss: 0.7,
};

const b64 = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
const out = {};
let tris = 0;
for (const [name, height] of Object.entries(LIST)) {
  const mtl = fs.readFileSync(path.join(dir, name + ".mtl"), "utf8");
  const palette = [];
  const byName = {};
  let cur = "";
  for (const line of mtl.split("\n")) {
    const [k, ...v] = line.trim().split(/\s+/);
    if (k === "newmtl") cur = v[0];
    // Kd в Blender 2.79 — линейный цвет; чуть осветляем под палитру города
    if (k === "Kd") byName[cur] = palette.push(v.map((n) => Math.min(1, +(+n * 1.35).toFixed(4)))) - 1;
  }
  const verts = [];
  const faces = [];
  const mats = [];
  let mat = 0;
  for (const line of fs.readFileSync(path.join(dir, name + ".obj"), "utf8").split("\n")) {
    const [k, ...v] = line.trim().split(/\s+/);
    if (k === "v") verts.push(v.map(Number));
    else if (k === "usemtl") mat = byName[v[0]] ?? 0;
    else if (k === "f") {
      const ids = v.map((s) => {
        const i = parseInt(s, 10);
        return i < 0 ? verts.length + i : i - 1;
      });
      for (let t = 2; t < ids.length; t++) {
        faces.push(ids[0], ids[t - 1], ids[t]);
        mats.push(mat);
      }
    }
  }
  let min = [Infinity, Infinity, Infinity];
  let max = [-Infinity, -Infinity, -Infinity];
  for (const p of verts)
    for (let c = 0; c < 3; c++) {
      min[c] = Math.min(min[c], p[c]);
      max[c] = Math.max(max[c], p[c]);
    }
  const s = height / (max[1] - min[1]);
  const pos = new Int16Array(verts.length * 3);
  // центр основания — в начале координат
  verts.forEach((p, i) => {
    pos[i * 3] = Math.round((p[0] - (min[0] + max[0]) / 2) * s * 1000);
    pos[i * 3 + 1] = Math.round((p[1] - min[1]) * s * 1000);
    pos[i * 3 + 2] = Math.round((p[2] - (min[2] + max[2]) / 2) * s * 1000);
  });
  out[name] = { p: b64(pos), i: b64(new Uint16Array(faces)), m: b64(new Uint8Array(mats)), c: palette };
  tris += mats.length;
}
fs.writeFileSync("src/assets/nature.json", JSON.stringify(out));
console.log("models", Object.keys(out).length, "tris", tris, "KB", Math.round(fs.statSync("src/assets/nature.json").size / 1024));
