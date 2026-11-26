import {chromium} from "playwright";
import assert from "node:assert/strict";
import {startOffline} from "./browser-helpers.mjs";
const browser=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",headless:true});
const errors=[];
async function setup(touch){
  const p=await browser.newPage({viewport:{width:960,height:540},hasTouch:touch,isMobile:touch});
  p.on("pageerror",e=>errors.push(e.message));
  await p.goto("file:///F:/ProjectWar/client.html");
  await p.waitForFunction(()=>window.ProjectWar?.data);
  await p.evaluate(async()=>{const {World}=await import("projectwar/simulation.js"),step=World.prototype.step;World.prototype.step=function(dt){window.fixtureWorld=this;return step.call(this,dt);};});
  await startOffline(p,0);await p.click("#confirmDeployment");
  await p.waitForFunction(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId)?.hp>0);
  return p;
}
try{
 const pc=await setup(false),mobile=await setup(true);
 const layout=p=>p.evaluate(()=>[".telemetry",".weapons",".weapons button",".heat","#chat","#menuButton"].map(s=>{const el=document.querySelector(s),r=el.getBoundingClientRect(),c=getComputedStyle(el);return {s,x:r.x,y:r.y,w:r.width,h:r.height,font:c.fontSize};}));
 assert.deepEqual(await layout(mobile),await layout(pc));
 const boost=await mobile.locator("#boostPad").boundingBox(),weapons=await mobile.locator(".weapons").boundingBox();
 assert.ok(boost.x+boost.width<weapons.x);
 assert.ok(weapons.x-boost.x-boost.width<=15);
 assert.ok(boost.y>=weapons.y && boost.y+boost.height<=weapons.y+weapons.height);
 assert.equal(await pc.locator("#touchControls").isVisible(),false);
 assert.equal(await pc.locator("#game").evaluate(e=>getComputedStyle(e).cursor),"none");
 assert.equal(await pc.locator(".telemetry").evaluate(e=>getComputedStyle(e).cursor),"none");
 assert.equal(await pc.locator(".weapons button").first().evaluate(e=>getComputedStyle(e).cursor),"pointer");
 assert.equal(await pc.locator("#chatInput").evaluate(e=>getComputedStyle(e).cursor),"text");
 for(const selector of ['.weapons button[data-slot="0"]',"#menuButton","#chatLog"]){
  const r=await pc.locator(selector).boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2;
  await pc.mouse.move(x,y);
  const expected=Math.atan2(y*2-640,x*2-960);
  await pc.waitForFunction(expected=>Math.abs(fixtureWorld.actors.get(ProjectWar.playerId).input.aim-expected)<.001,expected);
 }
 await pc.click('.weapons button[data-slot="0"]');
 await pc.waitForFunction(()=>fixtureWorld.actors.get(ProjectWar.playerId).slot===0);
 await pc.click("#menuButton");
 assert.ok(await pc.locator("#battleMenu").isVisible());
 const aim=await pc.evaluate(()=>fixtureWorld.actors.get(ProjectWar.playerId).input.aim);
 await pc.mouse.move(400,300);await pc.waitForTimeout(100);
 assert.equal(await pc.evaluate(()=>fixtureWorld.actors.get(ProjectWar.playerId).input.aim),aim);
 await mobile.screenshot({path:"tmp/verification/mobile-original-hud.png"});
 assert.deepEqual(errors,[]);
 console.log("PASS identical PC/mobile HUD geometry, boost left of weapon slots, aiming over HUD/buttons and menu blocking");
}finally{await browser.close();}
