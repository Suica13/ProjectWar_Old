import assert from 'node:assert/strict';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';
// Usage: BENCH_CHROMIUM=/path/to/chrome node tools/verify-sprite-shader.mjs <reference-public>
const reference=process.argv[2];
if(!reference)throw Error('Pass a reference public directory containing the original battle-gl.js');
const server=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});
const [l]=await once(server.stdout,'data'),port=String(l).match(/:(\d+)/)[1];
let browser;
try{
 browser=await chromium.launch({executablePath:process.env.BENCH_CHROMIUM,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage();
 await page.route('**/check-draw',r=>r.fulfill({contentType:'text/html',body:'<title>Render test</title>'}));
 await page.route('**/variant/*.js',r=>{
  const f=path.basename(new URL(r.request().url()).pathname);
  return r.fulfill({path:(f==='battle-gl.js'?reference+'/':'public/')+f,contentType:'text/javascript'});
 });
 await page.goto('http://127.0.0.1:'+port+'/check-draw');
 const rows=await page.evaluate(async()=>{
  const variants=[];
  for(const dir of ['/','/variant/']){
   const {BattleGL}=await import(dir+'battle-gl.js'),c=document.createElement('canvas');c.width=167;c.height=103;
   document.body.append(c);variants.push(new BattleGL(c,{mobile:true}));
  }
  const stamp=document.createElement('canvas');stamp.width=stamp.height=24;const brush=stamp.getContext('2d');
  const color=brush.createLinearGradient(0,0,24,24);color.addColorStop(0,'#f404');color.addColorStop(1,'#8af');brush.fillStyle=color;brush.fillRect(0,0,24,24);
  function draw(ctx,pass){
   ctx.beginFrame();ctx.fillStyle='#565879';ctx.fillRect(0,0,164,102);
   ctx.drawImage(stamp,7,3,40,20);ctx.save();ctx.filter='hue-rotate(150deg)';ctx.drawImage(stamp,40,10);
   ctx.restore();ctx.drawImage(stamp,10,21);
   const g=ctx.createLinearGradient(10,22,66,56);g.addColorStop(0,'#ff0090');g.addColorStop(.6,'#0080ff55');g.addColorStop(1,'#ffbf00');
   ctx.fillStyle=g;ctx.fillRect(20,28,52,10);ctx.globalCompositeOperation='lighter';ctx.drawImage(stamp,43,33);
   ctx.globalCompositeOperation='source-over';
   if(ctx.beginShadowLayer(.5)){ctx.drawImage(stamp,15,42,120,40);ctx.endShadowLayer(.47);}
   ctx.drawImage(stamp,21,66);ctx.fillStyle='#98a';ctx.fillRect(79,14,9,6);
   ctx.endFrame(pass===1?.3:null);
   const gl=ctx.gl,a=new Uint8Array(ctx.canvas.width*ctx.canvas.height*4);
   gl.readPixels(0,0,ctx.canvas.width,ctx.canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,a);
   if(gl.getError())throw Error('WebGL error');
   return a;
  }
  const rows=[];
  for(let phase=0;phase<4;phase++){
   if(phase===2)for(const v of variants){v.canvas.width=237;v.canvas.height=155;}
   if(phase===3){
    for(const v of variants){
     const ext=v.gl.getExtension('WEBGL_lose_context');if(!ext)throw Error('No context loss extension');
     const lost=new Promise(res=>v.canvas.addEventListener('webglcontextlost',res,{once:true}));
     ext.loseContext();await lost;await new Promise(r=>setTimeout(r,40));
     const restored=new Promise(res=>v.canvas.addEventListener('webglcontextrestored',res,{once:true}));
     ext.restoreContext();await restored;
    }
   }
   const [a,b]=variants.map(v=>draw(v,phase));let changed=0;
   for(let i=0;i<a.length;i++)if(a[i]!==b[i])changed++;
   const unique=new Set();
   for(let i=0;i<a.length;i+=4)unique.add((a[i]<<16)+(a[i+1]<<8)+a[i+2]);
   if(unique.size<20)throw Error('Insufficient painted color variation');
   rows.push({phase,changed,channels:a.length,colors:unique.size});
  }
  return rows;
 });
 console.log(JSON.stringify(rows));assert.ok(rows.every(r=>!r.changed));
}finally{await browser?.close();server.kill();await once(server,'exit');}
