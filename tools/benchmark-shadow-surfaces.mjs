import assert from 'node:assert/strict';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';

assert.ok(process.argv[2],'Pass a reference public directory');
const server=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});
const [log]=await once(server.stdout,'data'),port=String(log).match(/:(\d+)/)[1];
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BENCH_CHROMIUM,headless:true});
 const page=await browser.newPage();
 await page.route('**/surfaces',r=>r.fulfill({contentType:'text/html',body:'<title>Shadow surface benchmark</title>'}));
 await page.route('**/reference/*.js',r=>r.fulfill({path:path.join(process.argv[2],path.basename(new URL(r.request().url()).pathname)),contentType:'text/javascript'}));
 await page.goto('http://127.0.0.1:'+port+'/surfaces');
 const rows=await page.evaluate(async()=>{
  const data=await(await fetch('/assets/rgm79.json')).json(),ids=['RGM_79_G','MS_06F','MS_09'];
  data.roster=Object.fromEntries(ids.map(id=>[id,data.roster[id]]));
  const {loadImages}=await import('/skeleton.js'),{World}=await import('/simulation.js'),images=await loadImages(data);
  const world=new World(data,false);
  for(let i=0;i<100;i++){const a=world.add('u'+i,false,(i%10+.5)*100,(Math.floor(i/10)+.5)*80,ids[i%ids.length]);a.angle=i*.36;}
  const actors=world.snapshot().actors,renderers=[];
  for(const prefix of ['/reference/','/']){
   const {drawEnvironmentActor}=await import(prefix+'actor-composite.js');
   const c=document.createElement('canvas');c.width=500;c.height=400;
   const ctx=c.getContext('2d',{willReadFrequently:true});ctx.scale(.5,.5);
   renderers.push({ctx,draw:drawEnvironmentActor});
  }
  const original=document.createElement.bind(document);let canvasCreations=0;
  document.createElement=(tag,...args)=>{if(tag==='canvas')canvasCreations++;return original(tag,...args);};
  const rows=[];
  for(const count of [20,50,100]){
   const passes=[],paintedPixels=[];
   for(let pass=0;pass<5;pass++){
    const comparison=[];
    for(const i of pass%2?[1,0]:[0,1]){
     const {ctx,draw}=renderers[i],time=1+pass*.2,start=performance.now();
     const before=canvasCreations;
     ctx.clearRect(0,0,1000,800);
     for(const a of actors.slice(0,count))draw(ctx,data,images,a,time,1,true,actors[0],true);
     comparison[i]=ctx.getImageData(0,0,500,400).data;
     passes.push({pass,variant:i?'candidate':'baseline',ms:performance.now()-start,canvases:canvasCreations-before});
    }
    let differences=0;
    for(let j=0;j<comparison[0].length;j++)if(comparison[0][j]!==comparison[1][j])differences++;
    let painted=0;
    for(let j=3;j<comparison[1].length;j+=4)if(comparison[1][j])painted++;
    if(painted<count*8)throw Error('Expected painted actors and shadows');
    paintedPixels.push(painted);
    if(differences)throw Error('Shadow pixels differ: '+count+'/'+pass+' = '+differences);
   }
   rows.push({count,comparedRgbaChannels:500*400*4*5,paintedPixels,passes});
  }
  return rows;
 });
 console.log(JSON.stringify(rows,null,2));
}finally{await browser?.close();server.kill();await once(server,'exit');}
