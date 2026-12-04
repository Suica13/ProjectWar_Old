import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import path from 'node:path';
import {chromium} from 'playwright';
const reference=process.argv[2];assert.ok(reference,'Pass the earlier public directory');
const server=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});
const [log]=await once(server.stdout,'data'),port=String(log).match(/:(\d+)/)[1];
const browser=await chromium.launch({executablePath:process.env.BENCH_CHROMIUM,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage();
 await page.route('**/shadow-parity',r=>r.fulfill({contentType:'text/html',body:'<title>Shadow stamp comparison</title>'}));
 await page.route('**/variant/*.js',r=>{
  const file=path.basename(new URL(r.request().url()).pathname);
  if(file==='actor-composite.js'||file==='skeleton.js')return r.fulfill({path:path.join(reference,file),contentType:'text/javascript'});
  return r.fulfill({contentType:'text/javascript',body:"export * from '/"+file+"';"});
 });
 await page.goto('http://127.0.0.1:'+port+'/shadow-parity');
 const rows=await page.evaluate(async()=>{
  const wanted=['RGM_79_G','MS_06F','MS_09','RX_77_2','MS_07B','MS_14A','EMS_10','RX_79_G','RX_75_MP'],data=await(await fetch('/assets/rgm79.json')).json();
  const ids=wanted.filter(id=>data.roster[id]);
  data.roster=Object.fromEntries(ids.map(id=>[id,data.roster[id]]));
  const {loadImages}=await import('/skeleton.js'),images=await loadImages(data),{World}=await import('/simulation.js'),{BattleGL}=await import('/battle-gl.js');
  const world=new World(data,false);
  for(let i=0;i<50;i++){const a=world.add('u'+i,false,160+(i%10)*150,110+Math.floor(i/10)*135,ids[i%ids.length]);a.angle=i*.23;}
  const actors=world.snapshot().actors,viewer={id:'viewer',x:-800,y:-900,elevation:0};
  const variants=[];
  for(const prefix of ['/','/variant/']){
   const {drawEnvironmentShadows}=await import(prefix+'actor-composite.js');
   const c=document.createElement('canvas');c.width=760;c.height=360;variants.push({ctx:new BattleGL(c,{mobile:true}),draw:drawEnvironmentShadows});
  }
  const rows=[];
  for(let t=0;t<3;t++){
   for(const [i,actor] of actors.entries()){
    actor.angle=i*.23+t*.11;actor.slot=t%2===0?0:1;
    actor.shield=t===2?0:actor.shield;
   }
   const outputs=[];
   for(const {ctx,draw} of variants){
    ctx.beginFrame();ctx.scale(.45,.45);
    const start=performance.now();
    if(!draw(ctx,data,images,actors,t,2.6,true,viewer))throw Error('No GPU shadows');
    ctx.endFrame();const gl=ctx.gl,bytes=new Uint8Array(760*360*4);gl.readPixels(0,0,760,360,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    outputs.push({bytes,ms:performance.now()-start});
   }
   let changed=0,lit=0,largestDifference=0;const a=outputs[0].bytes,b=outputs[1].bytes;
   for(let i=0;i<a.length;i++){if(a[i]!==b[i])changed++;largestDifference=Math.max(largestDifference,Math.abs(a[i]-b[i]));if(i%4===0&&a[i]!==20)lit++;}
   rows.push({unitTypes:ids.length,t,changed,largestDifference,painted:lit,ms:outputs.map(r=>r.ms)});
  }
  return rows;
 });
 console.log(JSON.stringify(rows));assert.ok(rows.every(r=>r.painted>100&&r.largestDifference<=2));
}finally{await browser.close();server.kill();await once(server,'exit');}
