// Сжимает исходные паки (CityVale GLTF + музыка Cozy Tunes) в компактные файлы для игры.
//
//   npm i --no-save sharp ffmpeg-static
//   node scripts/convert-assets.mjs <папка CityVale_Free_Starter_v2_GLTF> <папка "Cozy Tunes/Audio/Music">
//
// Результат: src/assets/cityvale.json, src/assets/textures.webp, src/assets/radio/*.mp3
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const require = createRequire(path.join(process.env.TOOLS_DIR || process.cwd(), "package.json"));
const sharp = require("sharp");

const [packDir, musicDir] = process.argv.slice(2);
if (!packDir) throw new Error("Укажите папку с паком CityVale");

const TEX = 128;

// имя в игре -> [файл без суффикса, LOD]
const MODELS = {
  mixedUse: ["Base_MixedUse_2F_Brick", 1],
  house1F: ["Base_Residential_House_1F", 1],
  shop: ["Base_Shop_1F_Wide", 1],
  cubic: ["House_Mod_Cubic1F", 1],
  ranch: ["House_Sub_RanchHouse", 1],
  bungalow: ["House_Trad_Bungalow", 1],
  bike: ["BikeRed", 2],
  chimney: ["BrickChimney", 2],
  compact: ["Car_Compact_Teal", 1],
  van: ["Van_Delivery_White", 1],
  fenceWhite: ["Fence_WhitePicket", 2],
  fenceIron: ["Fence_WroughtIron", 2],
  hydrant: ["FireHydrant", 2],
  hvac: ["HVAC_Unit", 2],
  lamp: ["Lamp_Vintage", 1],
  mailbox: ["MailBox", 2],
  manhole: ["ManholeCover", 2],
  picnic: ["PicnicTable", 2],
  awning: ["ShopAwning_Red", 2],
  stop: ["Sign_Stop", 1],
  stationBench: ["StationBench_Wood", 2],
  trashCan: ["StreetTrashCan", 2],
  oak: ["Tree_OldOak", 1],
  pine: ["Tree_ScotsPine", 1],
  birch: ["Tree_SilverBirch", 1],
  bushRound: ["Veg_BushRound", 2],
  flowerbed: ["Veg_FlowerBedOval", 2],
  hedge: ["Veg_HedgeStraight", 2],
  wall: ["Wall_Brick", 2],
  flowerbox: ["WindowFlowerBox", 2],
};
// дополнительные материалы для земли
const GROUND = {
  asphalt: "asphalt_albedo",
  sidewalk: "sidewalk_tiles_albedo",
  grass: "grass_albedo",
  cobble: "plaza_cobble_albedo",
  gravel: "park_gravel_albedo",
  concrete: "concrete_yard_albedo",
  soil: "soil_dark_albedo",
  brick: "brick_red_albedo",
  stone: "stone_limestone_albedo",
  wood: "wood_lumber_albedo",
};

const texDir = path.join(packDir, "Textures");
const assetDir = path.join(packDir, "assets");
const layers = [];
const layerOf = (file) => {
  let i = layers.indexOf(file);
  if (i < 0) i = layers.push(file) - 1;
  return i;
};
const ground = {};
for (const [k, prefix] of Object.entries(GROUND)) {
  ground[k] = layerOf(fs.readdirSync(texDir).find((f) => f.startsWith(prefix)));
}

const SIZE = { 5126: 4, 5123: 2, 5125: 4, 5121: 1 };
const COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const toSrgb = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
const b64 = (arr) => Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength).toString("base64");

const out = { tex: TEX, layers: 0, ground, models: {} };
for (const [key, [base, lod]] of Object.entries(MODELS)) {
  let file = path.join(assetDir, `Asset_${base}_LOD${lod}.gltf`);
  if (!fs.existsSync(file)) file = path.join(assetDir, `Asset_${base}_LOD0.gltf`);
  const g = JSON.parse(fs.readFileSync(file));
  const bin = fs.readFileSync(path.join(assetDir, g.buffers[0].uri));
  const read = (i) => {
    const a = g.accessors[i];
    const v = g.bufferViews[a.bufferView];
    const n = COMP[a.type];
    const cs = SIZE[a.componentType];
    const start = (v.byteOffset || 0) + (a.byteOffset || 0);
    const stride = v.byteStride || n * cs;
    const res = [];
    for (let k = 0; k < a.count; k++)
      for (let c = 0; c < n; c++) {
        const o = start + k * stride + c * cs;
        res.push(
          a.componentType === 5126 ? bin.readFloatLE(o)
            : a.componentType === 5123 ? bin.readUInt16LE(o)
              : a.componentType === 5121 ? bin.readUInt8(o)
                : bin.readUInt32LE(o),
        );
      }
    return res;
  };
  const buckets = { solid: null, card: null };
  const bucket = (name) => (buckets[name] ??= { p: [], n: [], uv: [], c: [], l: [], i: [] });
  for (const node of g.nodes) {
    if (node.mesh == null) continue;
    const t = node.translation || [0, 0, 0];
    const s = node.scale || [1, 1, 1];
    for (const prim of g.meshes[node.mesh].primitives) {
      const mat = g.materials[prim.material];
      const pbr = mat.pbrMetallicRoughness || {};
      const factor = pbr.baseColorFactor || [1, 1, 1, 1];
      let layer = 255;
      let tf = { offset: [0, 0], scale: [1, 1] };
      if (pbr.baseColorTexture) {
        const tex = g.textures[pbr.baseColorTexture.index];
        layer = layerOf(path.basename(g.images[tex.source].uri));
        tf = { ...tf, ...pbr.baseColorTexture.extensions?.KHR_texture_transform };
      }
      const card = mat.alphaMode === "MASK" || mat.alphaMode === "BLEND";
      // glow: 1 = окна, 2 = фонари/фары
      const glow = /WindowWarm/.test(mat.name) ? 1 : /LampGlow|Headlight/.test(mat.name) ? 2 : 0;
      const b = bucket(card ? "card" : "solid");
      const start = b.p.length / 3;
      const P = read(prim.attributes.POSITION);
      const N = read(prim.attributes.NORMAL);
      const UV = prim.attributes.TEXCOORD_0 != null ? read(prim.attributes.TEXCOORD_0) : null;
      const count = P.length / 3;
      for (let k = 0; k < count; k++) {
        for (let c = 0; c < 3; c++) {
          b.p.push(Math.round((P[k * 3 + c] * s[c] + t[c]) * 1000));
          b.n.push(Math.round(N[k * 3 + c] * 127));
          b.c.push(toSrgb(factor[c]));
        }
        const u = UV ? UV[k * 2] * tf.scale[0] + tf.offset[0] : 0;
        const v = UV ? UV[k * 2 + 1] * tf.scale[1] + tf.offset[1] : 0;
        b.uv.push(Math.max(-32000, Math.min(32000, Math.round(u * 1024))), Math.max(-32000, Math.min(32000, Math.round(v * 1024))));
        // младшие 6 бит — слой текстуры (63 = без текстуры), старшие 2 — свечение
        b.l.push((layer === 255 ? 63 : layer) | (glow << 6));
      }
      const idx = prim.indices != null ? read(prim.indices) : [...Array(count).keys()];
      for (const i of idx) b.i.push(i + start);
    }
  }
  out.models[key] = {};
  for (const [name, b] of Object.entries(buckets)) {
    if (!b) continue;
    const big = b.p.length / 3 > 65535;
    out.models[key][name] = {
      p: b64(new Int16Array(b.p)),
      n: b64(new Int8Array(b.n)),
      uv: b64(new Int16Array(b.uv)),
      c: b64(new Uint8Array(b.c)),
      l: b64(new Uint8Array(b.l)),
      i: b64(big ? new Uint32Array(b.i) : new Uint16Array(b.i)),
      big,
    };
  }
}
if (layers.length > 62) throw new Error("Слишком много текстур: " + layers.length);
out.layers = layers.length;

const tiles = await Promise.all(
  layers.map(async (f, i) => ({
    input: await sharp(path.join(texDir, f)).resize(TEX, TEX, { fit: "fill" }).ensureAlpha().png().toBuffer(),
    top: i * TEX,
    left: 0,
  })),
);
fs.mkdirSync("src/assets/radio", { recursive: true });
await sharp({ create: { width: TEX, height: TEX * layers.length, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite(tiles)
  .webp({ quality: 86, alphaQuality: 90 })
  .toFile("src/assets/textures.webp");
fs.writeFileSync("src/assets/cityvale.json", JSON.stringify(out));
console.log("models:", Object.keys(out.models).length, "layers:", layers.length);

if (musicDir) {
  const ffmpeg = process.env.FFMPEG || require("ffmpeg-static");
  for (const f of fs.readdirSync(musicDir).filter((f) => /\.(ogg|wav|mp3|flac)$/i.test(f))) {
    const to = path.join("src/assets/radio", f.replace(/\.\w+$/, ".mp3"));
    execFileSync(ffmpeg, ["-y", "-loglevel", "error", "-i", path.join(musicDir, f), "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", "72k", to]);
    console.log("audio:", to);
  }
}
