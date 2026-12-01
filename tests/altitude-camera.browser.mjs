import {spawn} from 'node:child_process';import {once} from 'node:events';import {chromium} from 'playwright';import assert from 'node:assert/strict';import {startOffline} from './browser-helpers.mjs';
const server=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});const [line]=await once(server.stdout,'data'),url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>{errors.push(e.stack);console.log(e.stack);});await page.goto(url);
 await page.evaluate(async()=>{const {World}=await import('/simulation.js'),step=World.prototype.step;World.prototype.step=function(dt){window.testWorld=this;step.call(this,dt);};});
 await startOffline(page,1);await page.waitForFunction(()=>ProjectWar.state?.match.phase==='active'&&document.querySelector('#sortieOverlay').hidden,null,{timeout:45000});

 await page.evaluate(()=>{window.testHeight=30;const w=testWorld,step=w.step.bind(w);w.step=dt=>{step(dt);const a=w.actors.get(ProjectWar.playerId);a.elevation=window.testHeight;a.entryActive=false;};});
 await page.waitForFunction(()=>Math.abs(ProjectWar.camera.heightFactor-1/1.232)<.005);
 let c=await page.evaluate(()=>ProjectWar.camera);assert.ok(c.zoom<c.baseZoom);assert.ok(Math.abs(c.zoom/c.baseZoom-1/1.232)<.005);
 await page.mouse.move(700,400);await page.mouse.wheel(0,-200);await page.waitForTimeout(250);const zoomed=await page.evaluate(()=>ProjectWar.camera);assert.ok(zoomed.baseZoom>c.baseZoom);assert.ok(Math.abs(zoomed.zoom/zoomed.baseZoom-1/1.232)<.005);
 await page.evaluate(()=>window.testHeight=1);await page.waitForFunction(()=>ProjectWar.camera.heightFactor>.995);const grounded=await page.evaluate(()=>ProjectWar.camera);assert.equal(grounded.baseZoom,zoomed.baseZoom);assert.deepEqual(errors,[]);console.log('PASS live altitude camera ascent, landing and independent wheel zoom');
}finally{await browser.close();server.kill();}
