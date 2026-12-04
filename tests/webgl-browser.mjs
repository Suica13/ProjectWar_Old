import {startTraining} from './browser-helpers.mjs';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import {identify} from './browser-helpers.mjs';
const child=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});const [log]=await once(child.stdout,'data'),port=String(log).match(/:(\d+)/)[1],url='http://127.0.0.1:'+port;
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});fs.mkdirSync('tmp/verification',{recursive:true});
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1920,height:1080},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await identify(page);await startTraining(page);await page.waitForFunction(()=>ProjectWar.graphics.quads>10);assert.equal(await page.evaluate(()=>ProjectWar.graphics.backend),'webgl');
  await page.mouse.move(mobile?500:1200,mobile?220:600);if(!mobile){await page.keyboard.down('KeyD');await page.keyboard.down('Shift');await page.mouse.down();await page.waitForTimeout(500);await page.mouse.up();await page.keyboard.up('Shift');await page.keyboard.up('KeyD');}else{await page.locator('#boostPad').dispatchEvent('pointerdown',{pointerId:1,pointerType:'touch',clientX:500,clientY:300,bubbles:true});await page.waitForTimeout(300);await page.locator('#boostPad').dispatchEvent('pointerup',{pointerId:1,pointerType:'touch',bubbles:true});}
  await page.screenshot({path:`tmp/verification/webgl-${mobile?'mobile':'desktop'}.png`});
  console.log(mobile?'mobile':'desktop',await page.evaluate(()=>ProjectWar.graphics));
  await page.evaluate(()=>{window.testGL=document.getElementById('battleGL').getContext('webgl');window.testGLExt=testGL.getExtension('WEBGL_lose_context');testGLExt.loseContext();});await page.waitForFunction(()=>ProjectWar.graphics.backend==='unavailable');await page.waitForTimeout(200);await page.evaluate(()=>testGLExt.restoreContext());await page.waitForFunction(()=>ProjectWar.graphics.backend==='webgl'&&ProjectWar.graphics.quads>10);
  await page.setViewportSize(mobile?{width:390,height:844}:{width:1280,height:720});await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>document.getElementById('game').width===document.getElementById('battleGL').width),true);assert.deepEqual(errors,[]);await page.close();
 }
 const page=await browser.newPage({viewport:{width:1280,height:720}});await page.goto(url+'/?renderer=canvas');await identify(page);await startTraining(page);assert.equal(await page.evaluate(()=>ProjectWar.graphics.backend),'webgl');
 const result=await page.evaluate(async()=>{
  const{BattleGL}=await import('/battle-gl.js'),{drawActor,loadImages}=await import('/skeleton.js');const data=ProjectWar.data,images=await loadImages(data),surface=document.createElement('canvas');surface.width=960;surface.height=540;const r=new BattleGL(surface,{mobile:true}),base=ProjectWar.state.actors[0];
  const render=()=>{r.beginFrame();for(let i=0;i<100;i++)drawActor(r,data,images,{...base,x:40+(i%10)*90,y:35+Math.floor(i/10)*50,angle:i*.1,staticPose:true},10,1,false);r.endFrame();};render();render();const steady={...r.stats};
  // The shadow target must preserve orientation, union overlapping parts, and restore normal colors.
  const shadowPixels=[];
  for(const [w,h] of [[960,540],[640,360]]){
   surface.width=w;surface.height=h;r.beginFrame();r.fillStyle='white';r.fillRect(0,0,w,h);
   if(!r.beginShadowLayer())throw Error('Shadow framebuffer unavailable');
   r.fillStyle='red';r.fillRect(20,20,40,40);r.fillStyle='blue';r.fillRect(40,20,40,40);r.endShadowLayer();
   r.fillStyle='#00ff00';r.fillRect(100,20,20,20);r.endFrame();
   const read=(x,y)=>{const px=new Uint8Array(4);r.gl.readPixels(x,h-y,1,1,r.gl.RGBA,r.gl.UNSIGNED_BYTE,px);return [...px];};
   shadowPixels.push({single:read(30,30),overlap:read(50,30),background:read(30,100),normal:read(110,30)});
  }
  surface.width=960;surface.height=540;
  const dynamic=document.createElement('canvas');dynamic.width=dynamic.height=16;const b=dynamic.getContext('2d');b.fillStyle='red';b.fillRect(0,0,16,16);r.beginFrame();r.drawImage(dynamic,0,0);r.endFrame();b.fillStyle='blue';b.fillRect(0,0,16,16);dynamic.renderVersion=1;r.beginFrame();r.drawImage(dynamic,0,0);r.endFrame();const px=new Uint8Array(4);r.gl.readPixels(8,532,1,1,r.gl.RGBA,r.gl.UNSIGNED_BYTE,px);
  const models=[data,...Object.values(data.roster||{})];
  for(let frame=0;frame<3;frame++){r.beginFrame();for(let i=0;i<100;i++){const model=models[i%models.length];drawActor(r,data,images,{...base,unitId:model.unit.id,kit:model.unit.weaponKits[0].id,x:40+(i%10)*90,y:35+Math.floor(i/10)*50,angle:i*.1,staticPose:true},10,1,false);}r.endFrame();}
  const mixed={...r.stats};
  const tiles=[];for(let i=0;i<25;i++){const t=document.createElement('canvas');t.width=t.height=900;const brush=t.getContext('2d');brush.fillStyle=i===0?'#ff00ff':'#00ff00';brush.fillRect(0,0,900,900);tiles.push(t);r.beginFrame();r.drawImage(t,0,0);r.endFrame();}
  r.beginFrame();r.drawImage(tiles[0],0,0);r.endFrame();const evicted=new Uint8Array(4);r.gl.readPixels(8,532,1,1,r.gl.RGBA,r.gl.UNSIGNED_BYTE,evicted);
  const oversized=document.createElement('canvas');oversized.width=5000;oversized.height=32;const big=oversized.getContext('2d');big.fillStyle='#ff00ff';big.fillRect(4500,0,32,32);r.beginFrame();r.drawImage(oversized,4500,0,32,32,0,0,32,32);r.endFrame();const cropped=new Uint8Array(4);r.gl.readPixels(8,532,1,1,r.gl.RGBA,r.gl.UNSIGNED_BYTE,cropped);
  return{atlasBudget:r.maxPages*r.pageSize*r.pageSize*4,shadowPixels,steady,mixed,updated:[...px],evicted:[...evicted],cropped:[...cropped],boundedBytes:r.stats.textureBytes,error:r.gl.getError()};
 });for(const p of result.shadowPixels){assert.ok(p.single[0]>=172&&p.single[0]<=175);assert.deepEqual(p.single,p.overlap);assert.deepEqual(p.background,[255,255,255,255]);assert.deepEqual(p.normal,[0,255,0,255]);}assert.ok(result.steady.quads>500);assert.equal(result.steady.uploads,0);assert.ok(result.steady.drawCalls<30);assert.ok(result.steady.textureBytes<=result.atlasBudget);assert.ok(result.updated[2]>200&&result.updated[0]<10);assert.ok(result.mixed.quads>500);assert.ok(result.mixed.textureBytes<=result.atlasBudget);assert.ok(result.boundedBytes<=result.atlasBudget);assert.deepEqual(result.evicted,[255,0,255,255]);assert.deepEqual(result.cropped,[255,0,255,255]);assert.equal(result.error,0);console.log('100-unit batch and mutable texture',result);await page.close();
 console.log('PASS WebGL desktop/mobile input, resize, context loss/restoration, legacy preference migration, batching and texture invalidation');
}finally{await browser.close();child.kill();await once(child,'exit');}
