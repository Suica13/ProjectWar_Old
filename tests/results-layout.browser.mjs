import {spawn} from 'node:child_process';import {once} from 'node:events';import {chromium} from 'playwright';import assert from 'node:assert/strict';import fs from 'node:fs';import {identify} from './browser-helpers.mjs';
const child=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});const [log]=await once(child.stdout,'data'),port=String(log).match(/:(\d+)/)[1];
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+port);await identify(page);
await page.evaluate(async()=>{
const {World}=await import('/simulation.js'),{SortieUI}=await import('/sortie-ui.js'),{loadBattleMap}=await import('/battle-map.js');
for(const id of ['sortieOverlay','resultsOverlay','redeploy','killFeed','resultCutin','killToast','sortieUnitInfo','battleFade','battleStartCutin','selectionCountdown'])document.getElementById(id)?.remove();
document.getElementById('start').hidden=true;
const data=ProjectWar.data,w=new World(data,false,data.battleMap),a=w.add('pilot');w.awaitDeployment(a);a.deploymentRoster=Array.from({length:4},()=>({unit:data.unit.id,kit:data.unit.weaponKits[0].id}));
const ui=new SortieUI(data,{profile:{unit:a.unitId,kit:a.kit}},await loadBattleMap(data.battleMap),()=>{},()=>{},{sendChat:text=>{window.sentText=text;}});ui.me=a;ui.time=w.time;ui.open();ui.update(w.snapshot(),a);window.fixture={ui,w,a};
});

await page.evaluate(()=>{const {ui,w,a}=fixture;ui.actions.isHost=()=>true;w.match.ended=true;w.match.endElapsed=6;w.match.gauge=[3200,1500];w.match.maxGauge=[5000,5000];w.match.factionRules={submode:'order'};const state=w.snapshot();state.actors=Array.from({length:50},(_,i)=>({...a,id:i===22?a.id:'test-'+i,name:'Pilot '+(i+1),team:i<25?0:1,kills:50-i,deaths:2,assists:4,score:10000-i*100}));a.team=0;window.resultState=state;ui.update(state,a);});
for(const [width,height] of [[1920,1080],[844,390]]){
 await page.setViewportSize({width,height});await page.waitForTimeout(150);
 await page.evaluate(()=>{fixture.ui.results.resultsLocated=false;fixture.ui.update(resultState,fixture.a);});
 const check=await page.evaluate(()=>{const root=document.getElementById('resultsOverlay'),row=root.querySelector('.result-self'),scroll=row.closest('.result-scroll'),r=row.getBoundingClientRect(),s=scroll.getBoundingClientRect(),b=document.getElementById('returnLobby').getBoundingClientRect(),p=root.getBoundingClientRect();return{counts:[...root.querySelectorAll('tbody')].map(b=>b.children.length),overflow:root.scrollHeight>root.clientHeight+2,visible:r.top>=s.top&&r.bottom<=s.bottom,scrolled:scroll.scrollTop,button:b.bottom<=p.bottom&&b.right<=p.right,bars:[...root.querySelectorAll('.result-team')].every(e=>{const r=e.getBoundingClientRect();return r.left>=p.left&&r.right<=p.right;}),images:root.querySelectorAll('img').length};});
 assert.deepEqual(check.counts,[25,25]);assert.equal(check.overflow,false);assert.equal(check.visible,true,JSON.stringify(check));assert.ok(check.scrolled>0);assert.equal(check.button,true);assert.equal(check.images,0);assert.equal(check.bars,true);
 const layout=await page.evaluate(()=>{const box=s=>document.querySelector(s).getBoundingClientRect(),a=box('.result-ranking'),c=box('.results-chat'),h=box('#resultsOverlay h1'),r=box('#resultsOverlay');return{height:Math.abs(a.height-c.height),margin:Math.abs((a.left-r.left)-(r.right-c.right)),center:Math.abs((h.left+h.right-r.left-r.right)/2)};});assert.ok(layout.height<1&&layout.margin<1&&layout.center<1,JSON.stringify(layout));
 await page.evaluate(()=>{fixture.ui.actions.returnLobby=()=>window.returnClicks=(window.returnClicks||0)+1;});
 const clicks=await page.evaluate(()=>window.returnClicks||0);await page.locator('#returnLobby').click({timeout:3000});assert.equal(await page.evaluate(()=>window.returnClicks),clicks+1);
 await page.screenshot({path:`tmp/verification/results-redesign-${width}.png`});
}
await page.locator('#resultsChatForm input').fill('Result chat test');await page.locator('#resultsChatForm button').click();assert.equal(await page.evaluate(()=>sentText),'Result chat test');
await page.evaluate(()=>{const line=document.createElement('div');line.textContent='Pilot: received message';document.getElementById('chatLog').append(line);fixture.ui.update(resultState,fixture.a);});assert.match(await page.locator('#resultsChatLog').textContent(),/received message/);assert.ok(!(await page.locator('.results-chat h2').textContent()).includes('?'));
const stable=await page.evaluate(()=>{const root=fixture.ui.results,s=root.querySelector('.result-self').closest('.result-scroll'),row=root.querySelector('.result-self');s.scrollTop=0;for(let i=0;i<10;i++)fixture.ui.update(resultState,fixture.a);return{top:s.scrollTop,same:root.querySelector('.result-self')===row};});assert.deepEqual(stable,{top:0,same:true});
await page.evaluate(()=>{fixture.ui.actions.isHost=()=>false;fixture.ui.update(resultState,fixture.a);});assert.equal(await page.locator('#returnLobby').isDisabled(),true);
await page.evaluate(()=>fixture.ui.close());assert.equal(await page.locator('#resultsOverlay tbody tr').count(),0);assert.deepEqual(errors,[]);console.log('PASS 50-player result rankings, auto-location, preserved scroll, desktop/mobile layout and reset');
}finally{await browser.close();child.kill();await once(child,'exit');}
