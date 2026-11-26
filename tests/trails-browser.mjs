import {chromium} from "playwright";
import assert from "node:assert/strict";
import {startOffline} from "./browser-helpers.mjs";
const browser=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",headless:true});
const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
page.on("pageerror",e=>errors.push(e.message));
try {
 await page.goto("file:///F:/ProjectWar/client.html");await page.waitForFunction(()=>window.ProjectWar?.data);
 await page.evaluate(async()=>{
  const {World}=await import("projectwar/simulation.js"),step=World.prototype.step;
  World.prototype.step=function(dt){window.fixtureWorld=this;step.call(this,dt);if(window.shooters && this.time>=(this.demoFireAt||0)){this.demoFireAt=this.time+.65;for(const a of shooters){a.en=100000;a.weaponHeat.fill(0);a.weaponHeatLocked.fill(false);this.emit(a,a.slot);}}};
  const {ProjectileTrails}=await import("projectwar/projectile-trails.js"),draw=ProjectileTrails.prototype.draw;
  ProjectileTrails.prototype.draw=function(...args){draw.apply(this,args);window.renderedTrails=[...this.records.values()].map(r=>({kind:r.trail.kind,color:r.trail.color,points:r.points.length,loaded:this.images[r.trail.texture]?.naturalWidth>0}));};
 });
 await startOffline(page,0);await page.click("#confirmDeployment");
 await page.evaluate(()=>{
  const w=fixtureWorld,me=w.actors.get(ProjectWar.playerId);w.map=null;
  const cases=[["RGM_79","beam_gun"],["MS_14A","beam_rifle"],["RGM_79","bazooka"],["RGM_79_G","missile"],["MS_06F","machine_gun"]];
  window.shooters=cases.map(([unit,category],i)=>{const a=w.add("trail-"+i,false,me.x-680,me.y-420+i*170,unit);const model=unit===ProjectWar.data.unit.id?ProjectWar.data:ProjectWar.data.roster[unit];a.slot=model.weapons.findIndex(w=>w.category===category);a.primarySlot=a.slot;a.angle=0;a.input={...a.input,slot:a.slot,aim:0};a.team=me.team;return a;});
 });
 await page.waitForFunction(()=>renderedTrails?.length>=5&&renderedTrails.every(t=>t.points>=3&&t.loaded));
 const trails=await page.evaluate(()=>renderedTrails);
 assert.ok(trails.some(t=>t.color==="#ff78c7"));assert.ok(trails.some(t=>t.color==="#ffe16b"));assert.ok(trails.some(t=>t.kind==="smoke"));assert.ok(trails.some(t=>t.kind==="tracer"));
 await page.waitForFunction(()=>fixtureWorld.time-(fixtureWorld.demoFireAt-.65)>.22 && fixtureWorld.time-(fixtureWorld.demoFireAt-.65)<.32);
 await page.screenshot({path:"tmp/verification/native-projectile-trails.png"});
 assert.deepEqual(errors,[]);
 console.log("PASS real battle renderer displays native pink/yellow beam trails and glow, white rocket/missile smoke and MG tracers");
}finally{await browser.close();}
