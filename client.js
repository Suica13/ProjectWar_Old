import {createHash} from 'node:crypto';
import {editorStore,handleEditorRequest} from './tools/editor-store.mjs';
const editor=editorStore(import.meta.dirname,process.env.PROJECTWAR_EDITOR_RESUME_TOKEN);
delete process.env.PROJECTWAR_EDITOR_RESUME_TOKEN;
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
const version=JSON.parse(fs.readFileSync(new URL("./package.json",import.meta.url),"utf8")).version;
const root = path.join(import.meta.dirname, "public");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".ogg": "audio/ogg",
  ".mp3": "audio/mpeg",
};
export const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(
      new URL(req.url, "http://localhost").pathname,
    );
  } catch {
    res.writeHead(400).end();
    return;
  }
  if(pathname==='/developer-status'&&req.method==='GET'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store',...(req.headers.origin==='null'?{'Access-Control-Allow-Origin':'null'}:{})});res.end(JSON.stringify({application:'ProjectWarDeveloper',projectId:createHash('sha256').update(import.meta.dirname.toLowerCase()).digest('hex').slice(0,16)}));return;}
  if(pathname==='/editor-save'){void handleEditorRequest(editor,req,res);return;}
  if(pathname==='/editor-data'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(editor.data()));return;}
  if (pathname === "/client-config") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        serverAddress: process.env.GAME_SERVER || "ws://127.0.0.1:13450/ws",
      }),
    );
    return;
  }
  const file = path.resolve(
    root,
    "." + (pathname === "/" ? "/index.html" : pathname),
  );
  if (!file.startsWith(root + path.sep)) {
    res.writeHead(403).end();
    return;
  }
  fs.readFile(file, (err, bytes) => {
    if (err) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": types[path.extname(file)] || "application/octet-stream",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
    });
    if(path.extname(file)===".html")bytes=bytes.toString("utf8").replace(/(<meta name="application-version" content=")[^"]*/,`$1${version}`).replace(/<title>.*?<\/title>/,`<title>ProjectWar ${version}</title>`);
    res.end(bytes);
  });
});
server.listen(Number(process.env.PORT || 4174), "127.0.0.1", () =>
  console.log(`ProjectWar Client http://127.0.0.1:${server.address().port}`),
);
