import { buildArmaments } from "./build-armaments.mjs";
buildArmaments();
await import("./package-balance-editor.mjs");
import fs from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "..");
const publicDir = path.join(root, "public");
const assets = {};
const mime = {
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".ogg": "audio/ogg",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
};
function collect(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(file);
    else if (mime[path.extname(file)])
      assets[
        path
          .relative(path.join(publicDir, "assets"), file)
          .replaceAll("\\", "/")
      ] =
        "data:" +
        mime[path.extname(file)] +
        ";base64," +
        fs.readFileSync(file).toString("base64");
  }
}
collect(path.join(publicDir, "assets"));
const imports = {};
for (const file of fs.readdirSync(publicDir).filter((f) => f.endsWith(".js"))) {
  const code = fs
    .readFileSync(path.join(publicDir, file), "utf8")
    .replace(
      /from\s+(["'])\.\/(.*?)\1/g,
      (_, q, name) => `from ${q}projectwar/${name}${q}`,
    );
  imports["projectwar/" + file] =
    "data:text/javascript;base64," + Buffer.from(code).toString("base64");
}
const safeJson = (value) => JSON.stringify(value).replaceAll("<", "\\u003c");
const pack = {
  version:JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8")).version,
  config: JSON.parse(fs.readFileSync(path.join(publicDir,'config.json'),'utf8')),
  data: JSON.parse(
    fs.readFileSync(path.join(publicDir, "assets/rgm79.json"), "utf8"),
  ),
  assets,
};
let html = fs.readFileSync(path.join(publicDir, "index.html"), "utf8");
html=html.replace(/(<meta name="application-version" content=")[^"]*/,`$1${pack.version}`);
html=html.replace(/<title>.*?<\/title>/,`<title>ProjectWar ${pack.version}</title>`);
html = html.replace(
  /<link rel="stylesheet" href="\/style.css"\s*\/>/,
  "<style>" +
    fs.readFileSync(path.join(publicDir, "style.css"), "utf8") +
    "</style>",
);
html = html.replace(
  '<script type="module" src="/game.js"></script>',
  `<script>globalThis.ProjectWarPack=${safeJson(pack)};</script>\n<script type="importmap">${safeJson({ imports })}</script>\n<script type="module">import 'projectwar/game.js';</script>`,
);
const dest = path.join(root, "build/ProjectWar-Client");
fs.mkdirSync(dest, { recursive: true });
fs.writeFileSync(path.join(dest, "client.html"), html);
fs.copyFileSync(path.join(root, "README.md"), path.join(dest, "README.md"));
fs.writeFileSync(path.join(root, "client.html"), html);
console.log(
  `Standalone client.html: ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(1)} MiB, ${Object.keys(assets).length} embedded assets`,
);
