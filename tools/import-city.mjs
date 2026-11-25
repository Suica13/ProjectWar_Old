import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
const duel = "F:/unity3D/UnityProject/ProjectDuel/Assets";
const out = path.resolve(
  import.meta.dirname,
  "../public/assets/maps/PVP_HK_01",
);
fs.mkdirSync(out, { recursive: true });
const manifest = [];
function copy(file) {
  const name = path.basename(file);
  fs.copyFileSync(file, path.join(out, name));
  manifest.push(path.relative(duel, file).replaceAll("\\", "/"));
  return "maps/PVP_HK_01/" + name;
}
const guidFiles = new Map();
for (const file of fs
  .readdirSync(duel, { recursive: true })
  .filter((f) => f.endsWith(".meta"))) {
  const full = path.join(duel, file);
  const m = fs.readFileSync(full, "utf8").match(/^guid: (\w+)/m);
  if (m) guidFiles.set(m[1], full.slice(0, -5));
}
const attrs = (s) =>
  Object.fromEntries(
    [...s.matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]),
  );
const tmxFile = path.join(
  duel,
  "Features/Battle/Prefabs/Map/MapTMX/PVP_HK_01.tmx",
);
const xml = fs.readFileSync(tmxFile, "utf8");
copy(tmxFile);
const mapattrs = attrs(xml.match(/<map ([^>]+)/)[1]);
const tilesets = [...xml.matchAll(/<tileset ([\s\S]*?)<\/tileset>/g)].map(
  (m) => {
    const a = attrs(m[1].split(">")[0]);
    const img = attrs(m[1].match(/<image ([^>]+)/)[1]);
    return {
      firstgid: +a.firstgid,
      tileWidth: +a.tilewidth,
      tileHeight: +a.tileheight,
      columns: +a.columns,
      file: copy(path.resolve(path.dirname(tmxFile), img.source)),
    };
  },
);
const layers = [...xml.matchAll(/<layer ([\s\S]*?)<\/layer>/g)]
  .filter((m) => attrs(m[1].split(">")[0]).visible !== "0")
  .map((m) => {
    const d = m[1].match(/<data ([^>]+)>([\s\S]*?)<\/data>/);
    const a = attrs(d[1]);
    let bytes = Buffer.from(d[2].trim(), "base64");
    if (a.compression === "zlib") bytes = zlib.inflateSync(bytes);
    else if (a.compression === "gzip") bytes = zlib.gunzipSync(bytes);
    return {
      name: attrs(m[1].split(">")[0]).name,
      tiles: Array.from({ length: bytes.length / 4 }, (_, i) =>
        bytes.readUInt32LE(i * 4),
      ),
    };
  });
const blocks = (text) =>
  [
    ...text.matchAll(/--- !u!(\d+) &(-?\d+)([^\n]*)\n([\s\S]*?)(?=--- !u!|$)/g),
  ].map((m) => ({
    type: +m[1],
    id: m[2],
    stripped: m[3].includes("stripped"),
    text: m[4],
  }));
const scalar = (b, k, fallback = 0) =>
  b.match(new RegExp("^\\s+" + k + ": (.*)$", "m"))?.[1]?.trim() ?? fallback;
const ref = (b, k) =>
  String(scalar(b, k, "")).match(/fileID: (-?\d+)/)?.[1] || "0";
const vec = (b, k, def = { x: 0, y: 0, z: 0 }) => {
  const t = scalar(b, k, "");
  return {
    ...def,
    ...Object.fromEntries(
      [...String(t).matchAll(/(\w): ([\d.eE+-]+)/g)].map((m) => [m[1], +m[2]]),
    ),
  };
};
const compose = (a, b) => {
  const c = Math.cos(a.r),
    s = Math.sin(a.r);
  return {
    x: a.x + c * b.x * a.sx - s * b.y * a.sy,
    y: a.y + s * b.x * a.sx + c * b.y * a.sy,
    r: a.r + b.r,
    sx: a.sx * b.sx,
    sy: a.sy * b.sy,
    active: a.active && b.active,
  };
};
const identity = { x: 0, y: 0, r: 0, sx: 1, sy: 1, active: true };
function graph(bs) {
  const byId = new Map(bs.map((b) => [b.id, b])),
    trans = new Map(
      bs
        .filter((b) => b.type === 4 && !b.stripped)
        .map((b) => [ref(b.text, "m_GameObject"), b]),
    );
  const cache = new Map();
  function world(id) {
    if (cache.has(id)) return cache.get(id);
    const b = byId.get(id);
    if (!b || b.stripped) return identity;
    const p = vec(b.text, "m_LocalPosition"),
      s = vec(b.text, "m_LocalScale", { x: 1, y: 1 }),
      q = vec(b.text, "m_LocalRotation", { z: 0, w: 1 });
    const go = byId.get(ref(b.text, "m_GameObject"));
    const w = compose(world(ref(b.text, "m_Father")), {
      x: p.x,
      y: p.y,
      sx: s.x,
      sy: s.y,
      r: 2 * Math.atan2(q.z, q.w),
      active: scalar(go?.text || "", "m_IsActive", 1) !== "0",
    });
    cache.set(id, w);
    return w;
  }
  return { byId, trans, world };
}
const prefab = path.join(
  duel,
  "Features/Battle/Prefabs/Map/PVP/PVP_HK_01.prefab",
);
copy(prefab);
const bs = blocks(fs.readFileSync(prefab, "utf8"));
const rootGraph = graph(bs);
const map = {
  id: "PVP_HK_01",
  source: "ProjectDuel",
  width: 2400,
  height: 3000,
  columns: +mapattrs.width,
  rows: +mapattrs.height,
  tileWidth: +mapattrs.tilewidth,
  tileHeight: +mapattrs.tileheight,
  tilesets,
  layers,
  sprites: [],
  obstacles: [],
  spawns: [],
};
function project(w) {
  return { x: 1200 + w.x * 100, y: 1500 - w.y * 100 };
}
for (const b of bs.filter(
  (b) => b.type === 1 && /m_Name: Team[12]SpawnPoint/.test(b.text),
)) {
  const team = +b.text.match(/Team([12])SpawnPoint/)[1] - 1;
  map.spawns[team] = {
    ...project(rootGraph.world(rootGraph.trans.get(b.id).id)),
    angle: team ? -Math.PI / 2 : Math.PI / 2,
  };
}
const spriteFiles = new Map();
for (const instance of bs.filter(
  (b) =>
    b.type === 1001 &&
    ref(b.text, "m_TransformParent") !== "3631519199389020970",
)) {
  const guid = instance.text.match(/m_SourcePrefab:.*guid: (\w+)/)[1];
  const file = guidFiles.get(guid);
  if (!file) throw Error("Unknown prefab " + guid);
  let parts = blocks(fs.readFileSync(file, "utf8"));
  const modifications = [
    ...instance.text.matchAll(
      /- target: \{fileID: (-?\d+),[^\n]*\n\s+propertyPath: ([^\n]+)\n\s+value: ([^\n]*)/g,
    ),
  ];
  for (const [, id, key, value] of modifications) {
    const b = parts.find((p) => p.id === id);
    if (!b) continue;
    if (key.startsWith("m_Local")) {
      const [field, axis] = key.split(".");
      if (axis)
        b.text = b.text.replace(
          new RegExp("(^  " + field + ": \\{[^}]*?" + axis + ": )[^,}]+", "m"),
          "$1" + value,
        );
    } else if (["m_Name", "m_IsActive"].includes(key))
      b.text = b.text.replace(
        new RegExp("(^  " + key + ": ).*", "m"),
        "$1" + value,
      );
  }
  const g = graph(parts);
  const label = path.basename(file, ".prefab");
  const buildingId = label.startsWith("House_")
    ? `building-${instance.id}`
    : null;
  for (const b of parts) {
    const go = g.byId.get(ref(b.text, "m_GameObject")),
      tr = g.trans.get(go?.id);
    if (!tr) continue;
    const w = compose(
      rootGraph.world(ref(instance.text, "m_TransformParent")),
      g.world(tr.id),
    );
    if (!w.active) continue;
    if (
      b.type === 212 &&
      scalar(b.text, "m_Enabled", 1) !== "0" &&
      scalar(go.text, "m_Name") !== "RingRange"
    ) {
      const spriteGuid = b.text.match(/m_Sprite:.*guid: (\w+)/)?.[1];
      if (!spriteGuid) continue;
      const imageFile = guidFiles.get(spriteGuid);
      if (!imageFile || !imageFile.endsWith(".png")) {
        if (/^0+$/.test(spriteGuid)) continue;
        throw Error("Unknown sprite " + spriteGuid);
      }
      if (!spriteFiles.has(spriteGuid))
        spriteFiles.set(spriteGuid, copy(imageFile));
      const png = fs.readFileSync(imageFile),
        meta = fs.readFileSync(imageFile + ".meta", "utf8"),
        ppu = +(meta.match(/spritePixelsToUnits: ([\d.]+)/)?.[1] || 100);
      const pivot = vec(meta, "spritePivot", { x: 0.5, y: 0.5 });
      map.sprites.push({
        buildingId,
        ...project(w),
        file: spriteFiles.get(spriteGuid),
        width: (png.readUInt32BE(16) / ppu) * 100 * w.sx,
        height: (png.readUInt32BE(20) / ppu) * 100 * w.sy,
        angle: -w.r,
        pivotX: pivot.x,
        pivotY: 1 - pivot.y,
        order: +scalar(b.text, "m_SortingOrder"),
        label,
      });
    }
    if (b.type === 61 && scalar(b.text, "m_IsTrigger") === "0") {
      const size = vec(b.text, "m_Size"),
        offset = vec(b.text, "m_Offset"),
        c = compose(w, { ...identity, x: offset.x, y: offset.y }),
        p = project(c);
      map.obstacles.push({
        id: buildingId,
        ...(buildingId ? { hp: 20000, maxHp: 20000 } : {}),
        ...p,
        width: Math.abs(size.x * w.sx * 100),
        height: Math.abs(size.y * w.sy * 100),
        angle: -w.r,
        label,
      });
    }
  }
}
// Double the city geometry, including tiles, buildings and deployment anchors.
for (const key of ["width", "height", "tileWidth", "tileHeight"]) map[key] *= 2;
for (const item of [...map.sprites, ...map.obstacles, ...map.spawns])
  for (const key of ["x", "y", "width", "height"])
    if (typeof item[key] === "number") item[key] *= 2;
map.obstacles = map.obstacles.filter(
  (o) => o.label !== "HQ" && !o.label.startsWith("ControlPoint"),
);
map.points = map.sprites
  .filter((s) => s.file.endsWith("/ControlPoint_A.png"))
  .map((s, i) => ({
    id: `point-${i}`,
    name: String(i + 1),
    x: s.x,
    y: s.y,
    radius: 280,
  }));
map.sprites.sort((a, b) => a.order - b.order);
map.manifest = [...new Set(manifest)];
fs.writeFileSync(path.join(out, "map.json"), JSON.stringify(map));
console.log(
  JSON.stringify({
    spawns: map.spawns,
    sprites: map.sprites.length,
    obstacles: map.obstacles.length,
    tiles: layers.map((l) => l.tiles.length),
    labels: [...new Set(map.sprites.map((s) => s.label))],
  }),
);
