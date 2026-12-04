// Run the same settings controls and timer a signed client uses, against packaged assets.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {chromium} from 'playwright';
import {identify} from '../tests/browser-helpers.mjs';
const [assetDir,output]=process.argv.slice(2);
assert.ok(assetDir&&output,'Pass packaged content directory and output JSON');
const root=path.resolve(assetDir),server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
 if(!file.startsWith(root+path.sep)){res.writeHead(404).end();return;}
 const stream=fs.createReadStream(file);
 stream.on('open',()=>{res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.ogg':'audio/ogg','.mp3':'audio/mpeg'})[path.extname(file)]||'application/octet-stream');stream.pipe(res);});
 stream.on('error',()=>res.writeHead(404).end());
});
server.listen(0,'127.0.0.1');await once(server,'listening');
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BENCH_CHROMIUM,headless:true,args:process.env.BENCH_SOFTWARE_GPU==='1'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
 const page=await browser.newPage({viewport:{width:844,height:390},deviceScaleFactor:2,isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);await identify(page);
 await page.tap('#shellSettings');
 const rows=[];
 for(const [scenario,count] of [['idle20',20],['battle50',50],['battle100',100]]){
  await page.selectOption('#benchmarkScenario',scenario);await page.tap('#runDeviceBenchmark');
  await page.waitForFunction(n=>ProjectWar.state?.actors.length===n,count,{timeout:60000});
  assert.equal(await page.evaluate(()=>ProjectWar.graphics.simulationThread),'worker');
  await page.waitForFunction(s=>JSON.parse(localStorage.getItem('projectwar.lastFrameCapture')||'null')?.scenario===s,scenario,{timeout:160000});
  await page.waitForSelector('#battleMenu[open]');
  const result=JSON.parse(await page.locator('#battleMenu details textarea').inputValue());
  assert.equal(result.status,'completed');assert.deepEqual(result.units,[count,count]);
  assert.ok(result.elapsedMs>=60000&&result.zoom[1]<.447&&result.visible[0]>0,JSON.stringify(result));
  assert.deepEqual(errors,[]);rows.push(result);
  fs.writeFileSync(output,JSON.stringify(rows,null,2));console.log(scenario,result.fps,result.p95FrameMs);
 }
}finally{await browser?.close();server.closeAllConnections();await new Promise(r=>server.close(r));}

