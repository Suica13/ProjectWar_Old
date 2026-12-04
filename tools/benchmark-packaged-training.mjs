// Run the shipped HTML and modules without source rewriting or synthetic frame timing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {once} from 'node:events';
import {chromium} from 'playwright';
import {identify,startTraining} from '../tests/browser-helpers.mjs';

const [baseDirectory,candidateDirectory,reportFile]=process.argv.slice(2);
assert.ok(baseDirectory&&candidateDirectory&&reportFile,'Pass both asset directories and a JSON report path');
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.ogg':'audio/ogg','.mp3':'audio/mpeg','.webp':'image/webp'};
const rows=[];
const density=Number(process.env.BENCH_DPR||1);
assert.ok(Number.isFinite(density)&&density>0);
const variants=[
 {directory:baseDirectory,limit:false},{directory:candidateDirectory,limit:false},
 {directory:candidateDirectory,limit:process.env.BENCH_TEST_PIXEL_LIMIT==='1'},{directory:baseDirectory,limit:false}
];
const browser=await chromium.launch({headless:true,executablePath:process.env.BENCH_CHROMIUM,
 args:process.env.BENCH_SOFTWARE_GPU==='1'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
try{
 for(const {directory,limit} of variants){
  const root=path.resolve(directory);
  const server=http.createServer((req,res)=>{
   const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
   const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
   if(!file.startsWith(root+path.sep)){res.writeHead(404).end();return;}
   const stream=fs.createReadStream(file);
   stream.on('open',()=>{res.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');stream.pipe(res);});
   stream.on('error',()=>res.writeHead(404).end());
  });
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const page=await browser.newPage({viewport:{width:844,height:390},deviceScaleFactor:density,hasTouch:true,isMobile:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
   await page.goto('http://127.0.0.1:'+server.address().port);
   await identify(page);
   await page.click('#shellSettings');
   await page.selectOption('#graphicsQuality','performance');
   if(limit)await page.locator('#limitWorldPixels').check();
   await page.click('#resume');
   await page.click('[data-section="lobby"]');await startTraining(page,process.env.BENCH_MAP||'PVP_HK_01');
   await page.click('#trainingControls');
   for(let i=4;i<20;i++)await page.locator('#trainingSpawn').click();
   await page.locator('#trainingPanel').evaluate(e=>e.close());
   await page.waitForFunction(()=>ProjectWar.state.actors.length===20);
   await page.locator('#viewport').hover();await page.mouse.wheel(0,3000);
   await page.waitForFunction(()=>ProjectWar.camera.baseZoom<.445);
   await page.waitForTimeout(5000);
   await page.click('#menuButton');await page.click('#recordBattleFrames');
   await page.waitForFunction(()=>JSON.parse(localStorage.getItem('projectwar.lastFrameCapture')||'null')?.status==='completed',null,{timeout:100000});
   await page.click('#menuButton');
   await page.locator('#battleMenu details').last().locator('summary').click();
   const report=JSON.parse(await page.locator('#battleMenu details textarea').inputValue());
   assert.deepEqual(errors,[]);assert.deepEqual(report.units,[20,20]);assert.equal(report.quality,'performance');
   assert.ok(report.elapsedMs>=60000&&report.visible[0]>0&&report.zoom[1]<.445);
   if(limit)assert.equal(report.limitWorldPixels,true);
   rows.push({directory:path.basename(directory),deviceScaleFactor:density,limitWorldPixels:limit,report});
   fs.writeFileSync(reportFile,JSON.stringify(rows,null,2));
   console.log(JSON.stringify({build:report.build,fps:report.fps,p95:report.p95FrameMs,visible:report.visible}));
  }finally{await page.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
 }
}finally{await browser.close();}
