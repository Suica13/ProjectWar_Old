import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 const result=await page.evaluate(async()=>{
  const {drawDeathTransition}=await import('projectwar/death-transition.js'),{loadEffects}=await import('projectwar/effects.js');
  const data=ProjectWar.data,images=await loadEffects(data),canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;z-index:99999;pointer-events:none';document.body.append(canvas);
  const ctx=canvas.getContext('2d'),a={id:'test',hp:0,clipStart:8,explosionAt:10,exploded:false};
  const previews=[];
  for(const texture of data.presentation.deathTransition.crackTextures){
   const c=document.createElement('canvas');c.width=1920;c.height=1080;const x=c.getContext('2d');x.drawImage(images[texture],0,0,1920,1080);
   const pixels=x.getImageData(0,0,1920,1080).data;let transparent=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]===0)transparent++;
   previews.push({texture,transparent});
  }
  drawDeathTransition(ctx,data,images,a,9,1920,1080);
  window.crackFixture={ctx,data,images,a,drawDeathTransition};return previews;
 });
 for(const item of result)assert.ok(item.transparent>1920*1080*.7,JSON.stringify(item));
 await page.screenshot({path:'tmp/verification/death-cracks.png'});
 const black=await page.evaluate(()=>{const f=window.crackFixture;f.a.exploded=true;f.drawDeathTransition(f.ctx,f.data,f.images,f.a,11.81,1920,1080);return Array.from(f.ctx.getImageData(960,540,1,1).data)});assert.deepEqual(black,[0,0,0,255]);
 assert.deepEqual(errors,[]);console.log('PASS both crack textures transparent, packaged assets loaded, full blackout opaque');
}finally{await browser.close()}
