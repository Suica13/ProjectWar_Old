import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {startOffline} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try {
 const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('file:///F:/ProjectWar/client.html');await page.waitForFunction(()=>window.ProjectWar?.data);
 await page.evaluate(async()=>{
  const {World}=await import('projectwar/simulation.js'),step=World.prototype.step;
  World.prototype.step=function(dt){window.testWorld=this;step.call(this,dt)};
  const add=CanvasGradient.prototype.addColorStop;window.smokePuffs=0;
  CanvasGradient.prototype.addColorStop=function(offset,color){if(color.startsWith('rgba(125,132,140,'))window.smokePuffs++;return add.call(this,offset,color)};
 });
 await startOffline(page,0);await page.click('#confirmDeployment');
 await page.evaluate(()=>{const a=testWorld.actors.get(ProjectWar.playerId);a.overheated=true;a.heat=100});
 await page.waitForTimeout(400);assert.ok(await page.evaluate(()=>smokePuffs)>0);
 await page.screenshot({path:'tmp/verification/overheated-thrusters.png'});
 await page.waitForFunction(()=>!testWorld.actors.get(ProjectWar.playerId).overheated);
 await page.waitForTimeout(100);const before=await page.evaluate(()=>smokePuffs);await page.waitForTimeout(150);
 assert.equal(await page.evaluate(()=>smokePuffs),before);
 assert.deepEqual(errors,[]);console.log('PASS overheating emits nozzle smoke and natural recovery stops it');
}finally{await browser.close()}
