import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify,startOffline} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true}),page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 await page.evaluate(async()=>{const{World}=await import('projectwar/simulation.js'),step=World.prototype.step;World.prototype.step=function(dt){const result=step.call(this,dt);if(this.actors.has(ProjectWar.playerId))window.testWorld=this;return result;};});
 await startOffline(page,0);await page.waitForFunction(()=>ProjectWar.state?.match.phase==='active',null,{timeout:25000});
 await page.evaluate(()=>testWorld.equip(testWorld.actors.get(ProjectWar.playerId),{unit:'RX_77_2',kit:'kit_2'}));
 await page.keyboard.press('Tab');await page.waitForFunction(()=>testWorld.actors.get(ProjectWar.playerId).secondarySlot===3);
 await page.waitForFunction(()=>document.querySelector('#secondaryButton kbd').textContent.includes('Tab'));
 await page.waitForTimeout(150);await page.keyboard.press('q');await page.waitForFunction(()=>testWorld.actors.get(ProjectWar.playerId).ammo[3]===4);
 await page.screenshot({path:'tmp/verification/secondary-cannon.png'});
 await page.evaluate(()=>testWorld.equip(testWorld.actors.get(ProjectWar.playerId),{unit:'RTX_440',kit:'standard'}));
 await page.keyboard.down('t');await page.waitForFunction(()=>testWorld.actors.get(ProjectWar.playerId).transformed);await page.waitForTimeout(700);assert.equal(await page.evaluate(()=>testWorld.actors.get(ProjectWar.playerId).transformed),true);await page.keyboard.up('t');
 await page.screenshot({path:'tmp/verification/native-transform.png'});await page.keyboard.press('t');await page.waitForFunction(()=>!testWorld.actors.get(ProjectWar.playerId).transformed);
 await page.evaluate(async()=>{
  const{loadImages,drawActor}=await import('projectwar/skeleton.js'),{World}=await import('projectwar/simulation.js');const data=ProjectWar.data,images=await loadImages(data),w=new World(data,false),canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1080;canvas.style.cssText='position:fixed;inset:0;background:#16222f;z-index:100000';document.body.append(canvas);const ctx=canvas.getContext('2d');
  for(const[id,row]of ['MS_06V','RX_75R','RTX_440','YMT_05'].map((id,i)=>[id,i]))for(const active of [false,true]){const a=w.add(id+active,false,active?950:400,120+row*260,id);w.equip(a,{unit:id});a.x=active?950:400;a.y=120+row*260;a.angle=Math.PI/2;a.transformed=active;a.preview=true;drawActor(ctx,data,images,a,w.time,2.6);ctx.fillStyle='white';ctx.font='18px sans-serif';ctx.fillText(id+(active?' / T':' / NORMAL'),a.x-100,a.y+100);}
 });
 await page.screenshot({path:'tmp/verification/native-transform-grid.png'});assert.deepEqual(errors,[]);console.log('PASS real Tab/Q controls, T toggle, all four native form renders');
}finally{await browser.close();}
