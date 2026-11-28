import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify,startOffline} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true}),page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 await page.evaluate(async()=>{const {World}=await import('projectwar/simulation.js'),step=World.prototype.step;World.prototype.step=function(dt){const result=step.call(this,dt);if(this.actors.has(ProjectWar.playerId))window.testWorld=this;return result;};});
 await startOffline(page,0);await page.waitForFunction(()=>ProjectWar.state?.match.phase==='active',null,{timeout:25000});
 await page.evaluate(()=>{const w=testWorld,a=w.actors.get(ProjectWar.playerId);w.equip(a,{unit:'RX_79_BD_1',kit:'kit_0'});});
 await page.keyboard.down('f');await page.waitForTimeout(420);
 assert.ok(await page.locator('.system-status').isVisible());
 const partial=await page.evaluate(()=>testWorld.actors.get(ProjectWar.playerId).systemCharge);assert.ok(partial>0&&partial<1);
 await page.keyboard.up('f');await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>testWorld.actors.get(ProjectWar.playerId).systemCharge),0);
 await page.keyboard.down('f');await page.waitForFunction(()=>testWorld.actors.get(ProjectWar.playerId).systemId==='EXAM');await page.waitForTimeout(350);
 assert.equal(await page.locator('.system-overlay').isVisible(),true);await page.screenshot({path:'tmp/verification/exam-start.png'});await page.keyboard.up('f');
 await page.evaluate(()=>{const a=testWorld.actors.get(ProjectWar.playerId);a.systemUntil=testWorld.time+.05;});await page.waitForTimeout(150);assert.equal(await page.locator('.system-overlay').isVisible(),false);
 await page.evaluate(()=>{const w=testWorld,a=w.actors.get(ProjectWar.playerId);w.equip(a,{unit:'RX_80PR',kit:'kit_0'});});await page.keyboard.down('f');await page.waitForFunction(()=>testWorld.actors.get(ProjectWar.playerId).systemId==='HADES');await page.waitForTimeout(250);await page.screenshot({path:'tmp/verification/hades-start.png'});await page.keyboard.up('f');
 await page.evaluate(()=>{const w=testWorld,a=w.actors.get(ProjectWar.playerId);w.equip(a,{unit:'MS_07H'});});await page.keyboard.press('g');await page.waitForTimeout(1300);assert.ok(await page.evaluate(()=>testWorld.actors.get(ProjectWar.playerId).elevation>40));await page.screenshot({path:'tmp/verification/flight-mode.png'});
 assert.deepEqual(errors,[]);assert.deepEqual(await page.evaluate(()=>ProjectWar.presentation.audioErrors),[]);
 console.log('PASS real F hold/cancel, EXAM and HADES rendering, G flight, audio assets and system cleanup');
}catch(e){console.log(errors);console.log(await page.evaluate(()=>({actor:testWorld.actors.get(ProjectWar.playerId),state:ProjectWar.state.match,overlay:document.querySelector(".system-overlay")?.outerHTML})));throw e;}finally{await browser.close()}
