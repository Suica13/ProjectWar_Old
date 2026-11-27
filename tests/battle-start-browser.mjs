import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify,startOffline} from './browser-helpers.mjs';
const b=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true}),p=await b.newPage({viewport:{width:1920,height:1080}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
try{
 await p.goto('file:///F:/ProjectWar/client.html');await identify(p);
 await p.evaluate(async()=>{const {World}=await import('projectwar/simulation.js');const step=World.prototype.step;World.prototype.step=function(dt){window.world=this;return step.call(this,dt)}});
 await startOffline(p,0);await p.waitForFunction(()=>window.world);await p.evaluate(()=>{world.match.introElapsed=13.98});
 await p.waitForFunction(()=>document.querySelector('#battleStartCutin').getAnimations().length===1);
 await p.evaluate(()=>window.cutinAnimation=document.querySelector('#battleStartCutin').getAnimations()[0]);
 await p.waitForTimeout(700);
 const result=await p.evaluate(()=>{const el=document.querySelector('#battleStartCutin');return {same:el.getAnimations()[0]===cutinAnimation,time:cutinAnimation.currentTime,opacity:Number(getComputedStyle(el).opacity),hidden:el.hidden}});
 assert.equal(result.same,true);assert.ok(result.time>650&&result.time<1800);assert.ok(result.opacity>.95);assert.equal(result.hidden,false);
 await p.screenshot({path:'tmp/verification/v036-battle-start.png'});
 await p.waitForFunction(()=>ProjectWar.state.match.phase==='active');assert.equal(await p.locator('#battleStartCutin').isVisible(),false);assert.deepEqual(errors,[]);
 console.log('PASS Battle Start uses one continuous compositor fade across repeated HUD updates and ends before action');
}finally{await b.close()}
