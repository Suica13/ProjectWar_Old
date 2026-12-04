import {attachSpriteBounds} from './build-sprite-bounds.mjs';
import {createHash} from 'node:crypto';
import {readArmory} from './build-armaments.mjs';
import {releaseCatalog} from '../public/editor-model.js';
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
    ).replace(/(import\s*(?:\(\s*)?)(["'])\.\/(.*?)\2/g,
      (_,prefix,q,name)=>`${prefix}${q}projectwar/${name}${q}`);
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
const releaseData=attachSpriteBounds(releaseCatalog(pack.data),path.join(publicDir,"assets"));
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
const productionImports={...imports};
const ids=[releaseData.unit.id,...Object.keys(releaseData.roster)];
// Reuse the rewritten module: data URLs cannot resolve relative imports.
const catalog=Buffer.from(imports['projectwar/catalog.js'].split(',')[1],'base64').toString('utf8').replace(/export const UNIT_IDS = \[[\s\S]*?\];/,'export const UNIT_IDS = '+JSON.stringify(ids)+';');
productionImports['projectwar/catalog.js']='data:text/javascript;base64,'+Buffer.from(catalog).toString('base64');
productionImports['projectwar/unit-editor.js']='data:text/javascript;base64,'+Buffer.from('export function mountUnitEditor(){};export function renderWeaponLibrary(){};export const isDeveloperBuild=()=>false;').toString('base64');
const production=html.replace(safeJson(pack),safeJson({...pack,data:releaseData})).replace(safeJson({imports}),safeJson({imports:productionImports}));
fs.writeFileSync(path.join(dest, "client.html"), production);
const editor={armory:readArmory(),nativeConfigurations:JSON.parse(fs.readFileSync(path.join(root,'data/armaments/native-configurations.json'),'utf8'))};editor.revision=createHash('sha256').update(JSON.stringify(editor.armory)).digest('hex');
html=html.replace(safeJson(pack),safeJson({...pack,editor}));
fs.copyFileSync(path.join(root, "README.md"), path.join(dest, "README.md"));
const projectId=createHash('sha256').update(root.toLowerCase()).digest('hex').slice(0,16);
html=html.replace("import 'projectwar/game.js';",`let connected=false;if(location.protocol==='file:'&&!new URL(location.href).searchParams.has('standalone')){try{const response=await fetch('http://127.0.0.1:4174/developer-status',{signal:AbortSignal.timeout(900)});const status=await response.json();if(status.projectId==='${projectId}'){connected=true;const carry={};for(const key of ['projectwar-profile','projectwar-player-id','projectwar.settings']){const value=localStorage.getItem(key);if(value!==null)carry[key]=value;}location.replace('http://127.0.0.1:4174/#developer-profile='+encodeURIComponent(JSON.stringify(carry)));}}catch{}}if(!connected)await import('projectwar/game.js');`);
fs.writeFileSync(path.join(root, "client.html"), html);
console.log(
  `Standalone client.html: ${(Buffer.byteLength(html) / 1024 / 1024).toFixed(1)} MiB, ${Object.keys(assets).length} embedded assets`,
);
