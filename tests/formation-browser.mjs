import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {identify,startOffline} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
 await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 await page.click('[data-section="base"]');await page.click('[data-page="formation"]');
 assert.equal(await page.locator('#formationCards .formation-card').count(),4);
 assert.equal(await page.locator('.formation-pilot').count(),4);
 await page.locator('.formation-unit').first().selectOption('RX_78_1');
 await page.locator('.formation-unit').nth(1).selectOption('MS_14A');
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('projectwar-profile')));
 assert.deepEqual(saved.formation,['RX_78_1','MS_14A','RGM_79_G','MS_09']);
 assert.equal(await page.locator('.resource-supplies').evaluate(e=>getComputedStyle(e).color),'rgb(131, 212, 154)');
 await page.screenshot({path:'tmp/verification/formation-four-units.png'});
 await page.reload();await identify(page);await page.click('[data-section="base"]');await page.click('[data-page="formation"]');
 assert.equal(await page.locator('.formation-unit').first().inputValue(),'RX_78_1');
 await page.evaluate(async()=>{
  const {World}=await import('projectwar/simulation.js'),step=World.prototype.step;
  World.prototype.step=function(dt){window.fixtureWorld=this;return step.call(this,dt)};
  const {CombatEffects}=await import('projectwar/effects.js'),draw=CombatEffects.prototype.draw;
  CombatEffects.prototype.draw=function(...args){const result=draw.apply(this,args);window.hitDrawn=this.drawn>0&&[...this.events.values()].some(e=>e.type==='hit'&&e.effect==='Cqb_Hit_1');return result};
 });
 await startOffline(page,0);
 assert.equal(await page.locator('#sortieCards button').count(),4);
 assert.equal(await page.locator('#sortieCards [data-unit="RGM_79"]').count(),0);
 await page.click('#sortieCards [data-unit="MS_09"]');await page.click('#confirmDeployment');
 await page.evaluate(()=>{
  const w=fixtureWorld,a=w.actors.get(ProjectWar.playerId);window.testActor=a;
  w.map.obstacles=[{id:'test-wall',x:a.x+150,y:a.y,width:120,height:240,angle:0,hp:20000,maxHp:20000}];
  a.angle=0;a.elevation=0;a.slot=a.input.slot=0;a.switchUntil=0;
  const input=w.input.bind(w);w.input=(id,value)=>input(id,id===a.id?{slot:0,aim:0,fire:true}:value);
 });
 await page.waitForFunction(()=>fixtureWorld.map.obstacles[0].hp<20000&&window.hitDrawn);
 await page.screenshot({path:'tmp/verification/melee-building-hit.png'});
 assert.deepEqual(errors,[]);
 console.log('PASS four-unit formation, persistence, pilot placeholders, restricted sortie list, Greed supplies, live melee building damage and hit rendering');
} finally {await browser.close()}
