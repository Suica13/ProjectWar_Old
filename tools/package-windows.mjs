import {releaseCatalog} from '../public/editor-model.js';
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import "./package-client.mjs";
const root = path.resolve(import.meta.dirname, ".."),
  out = path.join(root, "build");
const csc = "C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe";
for (const kind of ["Server"]) {
  const dest = path.join(out, process.argv[2] || "ProjectWar-" + kind);
  fs.mkdirSync(path.join(dest, "runtime"), { recursive: true });
  fs.copyFileSync(process.execPath, path.join(dest, "runtime/node.exe"));
  const nodeLicense = path.join(path.dirname(process.execPath), "LICENSE");
  if (fs.existsSync(nodeLicense))
    fs.copyFileSync(nodeLicense, path.join(dest, "runtime/LICENSE"));
  fs.copyFileSync(path.join(root, "README.md"), path.join(dest, "README.md"));
  fs.copyFileSync(path.join(root, "cfg.json"), path.join(dest, "cfg.json"));
  fs.copyFileSync(
    path.join(root, "package.json"),
    path.join(dest, "package.json"),
  );
  fs.copyFileSync(
    path.join(root, kind === "Client" ? "client.js" : "server.js"),
    path.join(dest, kind === "Client" ? "client.js" : "server.js"),
  );
  if (kind === "Client")
    fs.cpSync(path.join(root, "public"), path.join(dest, "public"), {
      recursive: true,
    });
  else {
    fs.mkdirSync(path.join(dest, "public/assets"), { recursive: true });
    for (const file of [
      "room-limits.js",
      "state-stream.js",
      "entry-animation.js",
      "simulation.js",
      "unit-abilities.js",
      "pilot-sync.js",
      "combat-view.js",
      "ai.js",
      "battle-map.js",
      "skeleton.js",
      "rig.js",
      "animation-state.js",
      "assets.js",
      "catalog.js",
      "assets/rgm79.json",
    ])
      fs.copyFileSync(
        path.join(root, "public", file),
        path.join(dest, "public", file),
      );
    const release=releaseCatalog(JSON.parse(fs.readFileSync(path.join(root,'public/assets/rgm79.json'),'utf8')));
    fs.writeFileSync(path.join(dest,'public/assets/rgm79.json'),JSON.stringify(release));
    const catalogFile=path.join(dest,'public/catalog.js');fs.writeFileSync(catalogFile,fs.readFileSync(catalogFile,'utf8').replace(/export const UNIT_IDS = \[[\s\S]*?\];/,'export const UNIT_IDS = '+JSON.stringify([release.unit.id,...Object.keys(release.roster)])+';'));
    // Include the complete local module closure (new simulation helpers included).
    for(const file of fs.readdirSync(path.join(root,'public')).filter(f=>f.endsWith('.js')&&f!=='catalog.js'&&!['unit-editor.js','armament-compiler.js','editor-model.js','weapon-templates.js'].includes(f)))fs.copyFileSync(path.join(root,'public',file),path.join(dest,'public',file));
    fs.cpSync(
      path.join(root, "node_modules/ws"),
      path.join(dest, "node_modules/ws"),
      { recursive: true },
    );
  }
  const args = [
    "/nologo",
    "/target:winexe",
    "/platform:x64",
    "/r:System.dll",
    "/r:System.Core.dll",
    "/r:System.Drawing.dll",
    "/r:System.Windows.Forms.dll",
    "/out:" + path.join(dest, "ProjectWar-" + kind + ".exe"),
  ];
  if (kind === "Client") {
    args.push("/define:CLIENT");
    for (const file of [
      "Microsoft.Web.WebView2.Core.dll",
      "Microsoft.Web.WebView2.WinForms.dll",
      "WebView2Loader.dll",
    ])
      fs.rmSync(path.join(dest, file), { force: true });
  }
  const version=JSON.parse(fs.readFileSync(path.join(root,"package.json"),"utf8")).version;
  const assemblyVersion=version.split("-")[0]+".0",versionFile=path.join(out,"VersionInfo.cs");
  fs.writeFileSync(versionFile,`[assembly: System.Reflection.AssemblyVersion("${assemblyVersion}")]\n[assembly: System.Reflection.AssemblyFileVersion("${assemblyVersion}")]\n`);
  args.push(versionFile,path.join(root, "apps/windows/Launcher.cs"));
  execFileSync(csc, args, { stdio: "inherit" });
  console.log(dest);
}
