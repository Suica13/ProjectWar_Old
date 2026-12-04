import {attachSpriteBounds} from './build-sprite-bounds.mjs';
// Draw two renderers against the same saved simulation frames, independent of wall time.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';

const reference=process.argv[2];
assert.ok(reference,'Pass a baseline public directory');
const server=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});
let browser;
try{
 const [log]=await once(server.stdout,'data'),port=String(log).match(/:(\d+)/)[1];
 browser=await chromium.launch({headless:true,executablePath:process.env.BENCH_CHROMIUM,
  args:process.env.BENCH_SOFTWARE_GPU==='1'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]});
 const page=await browser.newPage();
 await page.route('**/replay-view',route=>route.fulfill({contentType:'text/html',body:'<title>Battle replay benchmark</title>'}));
 await page.route('**/reference/*.js',route=>route.fulfill({path:path.join(reference,path.basename(new URL(route.request().url()).pathname)),contentType:'text/javascript'}));
 await page.goto('http://127.0.0.1:'+port+'/replay-view');
 const geometry=attachSpriteBounds(JSON.parse(fs.readFileSync('public/assets/rgm79.json')),'public/assets').spriteBounds;
 const results=await page.evaluate(async ({bounds,trimSprites})=>{
  const {NEWCITY_MAP:map}=await import('/newcity-map.js'),{World}=await import('/simulation.js');
  const {loadBattleMap}=await import('/battle-map.js'),{loadImages}=await import('/skeleton.js');
  const cache=await loadBattleMap(map),data=await(await fetch('/assets/rgm79.json')).json();
  const ids=['RGM_79_G','MS_06F','MS_09','EMS_10'];
  data.roster=Object.fromEntries(ids.map(id=>[id,data.roster[id]]));data.battleMap=map;
  data.spriteBounds=bounds;
  const images=await loadImages(data),variants=[];
  for(const prefix of ['/reference/','/']){
   const {BattleGL}=await import(prefix+'battle-gl.js'),{drawChunkedMap}=await import(prefix+'map-chunks.js');
   const {drawActor}=await import(prefix+'skeleton.js');
   const canvas=document.createElement('canvas');canvas.width=464;canvas.height=215;
   const ctx=new BattleGL(canvas,{mobile:true,trimSprites:prefix==='/'&&trimSprites});
   const calls={};
   for(const name of ['bindTexture','blendFunc','uniform1f','bindBuffer']){
    calls[name]=0;
    const native=ctx.gl[name];ctx.gl[name]=function(...args){calls[name]++;return native.apply(this,args);};
   }
   variants.push({ctx,drawActor,drawChunkedMap,calls});
  }
  const rows=[];
  for(const count of [20,50,100]){
   let seed=131;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
   const world=new World(data,false,map);world.aiSeed=123;world.finishMatch=()=>{};
   for(let i=0;i<count;i++){
    const a=world.add('p'+i,count!==20,map.width/2+(i%10-5)*90,map.height/2+(Math.floor(i/10)-4)*80,ids[i%ids.length]);
    a.team=i%2;a.hp=1e8;
   }
   const frames=[];
   for(let i=0;i<180;i++){world.step(1/60);if(i>=60&&i%3===0)frames.push(structuredClone(world.snapshot()));}
   function draw(v,frame){
    const {ctx}=v,s=464/1920*(.4/.9),x=map.width/2-232/s,y=map.height/2-107.5/s;
    ctx.beginFrame();ctx.scale(s,s);ctx.translate(-x,-y);
    v.drawChunkedMap(ctx,map,cache,frame.buildings,{x,y,width:464/s,height:215/s});
    for(const a of frame.actors)v.drawActor(ctx,data,images,a,frame.time,2.6,true);
    ctx.endFrame();
   }
   const read=v=>{const gl=v.ctx.gl,p=new Uint8Array(464*215*4);gl.readPixels(0,0,464,215,gl.RGBA,gl.UNSIGNED_BYTE,p);return p;};
   let maxDiff=0,changed=0,compared=0;
   for(const frame of [frames[0],frames[19],frames[39]]){
    const [a,b]=variants.map(v=>{draw(v,frame);return read(v);});
    for(let i=0;i<a.length;i++){const d=Math.abs(a[i]-b[i]);if(d)changed++;maxDiff=Math.max(maxDiff,d);}compared+=a.length;
   }
   const trials=[];
   for(const index of [0,1,1,0]){
    const v=variants[index],gl=v.ctx.gl;let draws=0;
    let uploads=0;
    for(const name in v.calls)v.calls[name]=0;
    const t=performance.now();
    for(const frame of frames){draw(v,frame);draws+=v.ctx.stats.drawCalls;uploads+=v.ctx.stats.geometryUploadBytes||0;}
    read(v); // Include GPU completion at the end of each identical 40-frame batch.
    trials.push({glCallsPerFrame:Object.fromEntries(Object.entries(v.calls).map(([k,n])=>[k,n/frames.length])),variant:index?'candidate':'baseline',msPerFrame:(performance.now()-t)/frames.length,geometryUploadBytes:uploads/frames.length||null,drawsPerFrame:draws/frames.length,error:gl.getError()});
   }
   rows.push({count,frames:frames.length,changed,compared,maxDiff,trials});
  }
  return rows;
 },{bounds:geometry,trimSprites:process.env.BENCH_TRIM==='1'});
 console.log(JSON.stringify(results,null,2));
 assert.ok(results.every(r=>r.maxDiff===0&&r.trials.every(t=>!t.error)),'Replay differs from reference pixels or generated a GPU error');
}finally{await browser?.close();server.kill();await once(server,'exit');}
