import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {startOffline} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
 await page.addInitScript(()=>localStorage.setItem('projectwar-profile',JSON.stringify({version:1,unit:'RGM_79',name:'GM',main:1,kit:'machine_gun',secondary:true})));
 await page.goto('file:///F:/ProjectWar/client.html');await page.waitForFunction(()=>window.ProjectWar?.data);
 await page.evaluate(async()=>{const {World}=await import('projectwar/simulation.js'),step=World.prototype.step;World.prototype.step=function(dt){window.testWorld=this;step.call(this,dt)};
 const fill=CanvasRenderingContext2D.prototype.fillText;window.okPaints=0;CanvasRenderingContext2D.prototype.fillText=function(text,...args){if(text==='OK')window.okPaints++;return fill.call(this,text,...args)};});
 await startOffline(page,0);await page.click('#confirmDeployment');await page.mouse.move(1200,500);await page.mouse.down();
 await page.waitForFunction(()=>testWorld.actors.get(ProjectWar.playerId).ammo[3]<29);
 const samples=await page.evaluate(async()=>{const result=[];for(let i=0;i<30;i++){await new Promise(r=>requestAnimationFrame(r));const a=testWorld.actors.get(ProjectWar.playerId),card=document.querySelector('[data-slot="1"]');result.push({ammo:a.ammo[3],cooling:card.classList.contains('cooling'),fill:card.dataset.actionProgress,ok:okPaints});}return result});
 assert.ok(samples.at(-1).ammo<samples[0].ammo);assert.ok(samples.every(s=>!s.cooling&&s.fill==='0'));assert.ok(samples.at(-1).ok-samples[0].ok>=25);
 await page.evaluate(()=>{const a=testWorld.actors.get(ProjectWar.playerId);a.ammo[3]=0});
 await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>testWorld.actors.get(ProjectWar.playerId).reload),0);
 await page.mouse.up();await page.mouse.down();await page.waitForFunction(()=>testWorld.actors.get(ProjectWar.playerId).reload>0);
 assert.equal(await page.locator('[data-slot="1"]').evaluate(e=>e.classList.contains('reloading')),true);
 await page.mouse.up();assert.deepEqual(errors,[]);
 console.log('PASS automatic fire keeps OK and cooldown card stable; empty held fire waits for a new press, which starts reload and its progress');
}finally{await browser.close()}
