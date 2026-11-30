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
const initialFit=await page.evaluate(()=>{const {ui,w,a}=fixture;ui.mapZoom.zoom=2;ui.open();ui.update(w.snapshot(),a);const c=document.getElementById('deploymentMap'),s=c.parentElement;return{zoom:ui.mapZoom.zoom,width:c.width,height:c.height,availableWidth:s.clientWidth,availableHeight:s.clientHeight};});assert.equal(initialFit.zoom,1);assert.ok(initialFit.width<=initialFit.availableWidth);assert.ok(initialFit.height<=initialFit.availableHeight);
await page.locator('#sortieCards .sortie-equipment').first().click();assert.equal(await page.locator('#sortieUnitInfo').isVisible(),true);await page.locator('#sortieUnitInfo button').click();
await page.locator('#sortieChatForm input').fill('部署测试');await page.locator('#sortieChatForm button').click();assert.equal(await page.evaluate(()=>sentText),'部署测试');
fs.mkdirSync('tmp/verification',{recursive:true});
for(const [width,height] of [[1920,1080],[844,390]]){await page.setViewportSize({width,height});await page.waitForTimeout(200);const size=await page.evaluate(()=>{const p=document.getElementById('sortieOverlay'),b=document.getElementById('confirmDeployment').getBoundingClientRect(),r=p.getBoundingClientRect();return {overflow:p.scrollHeight>p.clientHeight+2,button:b.bottom<=r.bottom,columns:getComputedStyle(document.getElementById('sortieCards')).gridTemplateColumns};});assert.equal(size.overflow,false,JSON.stringify(size));assert.equal(size.button,true);const aspect=await page.evaluate(()=>{const c=document.getElementById('deploymentMap'),r=c.getBoundingClientRect(),map=fixture.ui.data.battleMap;return {display:r.width/r.height,source:map.width/map.height,buffer:c.width/c.height};});assert.ok(Math.abs(aspect.display-aspect.source)<.005,JSON.stringify(aspect));assert.ok(Math.abs(aspect.display-aspect.buffer)<.005);await page.screenshot({path:`tmp/verification/sortie-${width}.png`});}
// The lower left is an independent WIP panel, aligned with communications.
const lower=await page.evaluate(()=>{const wip=document.querySelector('.sortie-wip'),chat=document.querySelector('.sortie-chat').getBoundingClientRect(),r=wip.getBoundingClientRect(),map=document.querySelector('.sortie-map-panel').getBoundingClientRect(),radar=document.querySelector('.deployment-map-shell .map-radar').getBoundingClientRect();return{text:wip.textContent,top:r.top,chatTop:chat.top,mapBottom:map.bottom,radarBottom:radar.bottom};});assert.equal(lower.text,'WIP');assert.ok(Math.abs(lower.top-lower.chatTop)<2);assert.ok(lower.mapBottom<lower.top);assert.ok(lower.radarBottom<=lower.mapBottom);
// Wheel and two-pointer pinch preserve bounds; snapshots stay fixed between radar scans.
await page.evaluate(()=>{const {ui,w,a}=fixture;ui.mapZoom.zoom=3;ui.mapPaintKey=null;ui.update(w.snapshot(),a);});
const zoomArea=await page.locator('.deployment-map-scroll').boundingBox();await page.mouse.move(zoomArea.x+zoomArea.width/2,zoomArea.y+zoomArea.height/2);await page.mouse.wheel(0,400);
assert.ok(await page.evaluate(()=>fixture.ui.mapZoom.zoom<3));
const zoomCheck=await page.evaluate(()=>{
 const {ui,w,a}=fixture,s=document.querySelector('.deployment-map-scroll'),r=s.getBoundingClientRect();
 // Synthetic pointers exercise pinch math; capture only accepts genuine browser pointers.
 const capture=s.setPointerCapture;s.setPointerCapture=()=>{};
 const send=(type,id,x)=>s.dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',button:0,clientX:r.left+x,clientY:r.top+50}));
 const before=ui.mapZoom.zoom;send('pointerdown',11,40);send('pointerdown',12,140);send('pointermove',12,200);send('pointerup',11,40);send('pointerup',12,200);s.setPointerCapture=capture;
 const pinch=ui.mapZoom.zoom;ui.mapSnapshotAt=performance.now();const snapshot=ui.mapSnapshot;ui.update(w.snapshot(),a);const same=ui.mapSnapshot===snapshot;
 ui.mapSnapshotAt-=1001;ui.update(w.snapshot(),a);return{before,pinch,same,renewed:ui.mapSnapshot!==snapshot,radar:!!document.querySelector('.deployment-map-shell .map-radar')};
});assert.ok(zoomCheck.pinch>zoomCheck.before);assert.equal(zoomCheck.same,true);assert.equal(zoomCheck.renewed,true);assert.equal(zoomCheck.radar,true);
// Small maps keep stable scroll dimensions; living allies and enemies remain visible.
await page.evaluate(()=>{
 const {ui,w,a}=fixture;window.originalMap=ui.data.battleMap;
 ui.data={...ui.data,battleMap:{width:320,height:180,bases:[],spawns:[]}};
 const state=w.snapshot();state.points=[];state.actors=[{id:'ally',team:a.team,hp:100,x:80,y:90},{id:'enemy',team:1-a.team,hp:100,x:240,y:90},{id:'dead',team:1-a.team,hp:0,x:160,y:90}];
 ui.update(state,a);window.markerState=state;
});
await page.waitForTimeout(250);
const stable=await page.evaluate(async()=>{
 const {ui,a}=fixture,c=document.getElementById('deploymentMap'),sizes=[];
 for(let i=0;i<30;i++){ui.update(markerState,a);await new Promise(requestAnimationFrame);sizes.push([c.width,c.height,c.parentElement.clientWidth,c.parentElement.clientHeight].join(','));}
 const ctx=c.getContext('2d'),s=c.width/320;
 const pixel=x=>Array.from(ctx.getImageData(Math.round(x*s),Math.round(90*s),1,1).data).slice(0,3);
 return {sizes:[...new Set(sizes)],ally:pixel(80),enemy:pixel(240)};
});
assert.equal(stable.sizes.length,1,JSON.stringify(stable));assert.deepEqual(stable.ally,[96,200,255]);assert.deepEqual(stable.enemy,[255,98,110]);
await page.evaluate(()=>{const {ui,w,a}=fixture;ui.data={...ui.data,battleMap:originalMap};ui.update(w.snapshot(),a);});
// Drag panning must not select a marker; click coordinates remain correct after scrolling.
const area=await page.locator('.deployment-map-scroll').boundingBox();await page.mouse.move(area.x+area.width*.7,area.y+area.height*.7);await page.mouse.down();await page.mouse.move(area.x+area.width*.3,area.y+area.height*.3,{steps:10});await page.mouse.up();
assert.ok(await page.evaluate(()=>{const s=document.querySelector('.deployment-map-scroll');return s.scrollLeft>0||s.scrollTop>0;}));
const marker=await page.evaluate(()=>{const {ui,w,a}=fixture;w.points[0].owner=a.team;ui.mapSnapshotAt=-Infinity;ui.update(w.snapshot(),a);const m=ui.markers.find(p=>!p.base&&p.owner===a.team),c=document.getElementById('deploymentMap'),s=c.parentElement;s.scrollLeft=m.px-s.clientWidth/2;s.scrollTop=m.py-s.clientHeight/2;return m;});
const canvasBox=await page.locator('#deploymentMap').boundingBox(),dims=await page.locator('#deploymentMap').evaluate(c=>({w:c.width,h:c.height}));await page.mouse.click(canvasBox.x+marker.px*canvasBox.width/dims.w,canvasBox.y+marker.py*canvasBox.height/dims.h);assert.equal(await page.evaluate(()=>fixture.ui.spawnId),marker.id);
const effect=await page.evaluate(async()=>{const {AbilityPresentation}=await import('/ability-presentation.js'),host=document.createElement('div');host.style.cssText='position:absolute;width:700px;height:320px';document.body.append(host);const ui=new AbilityPresentation(host),image=document.createElement('canvas');image.width=400;image.height=100;let args;ui.ctx.drawImage=(...a)=>args=a;const data={unit:{abilities:[{id:'EXAM',type:'overdrive',effect:'start'}]},effects:{start:{texture:'test',frames:1,endFrame:0,fps:10,duration:2}}};const rows=[];for(const [w,h]of [[700,320],[320,700]]){host.style.width=w+'px';host.style.height=h+'px';ui.draw(data,{'effects/test':image},{hp:100,systemId:'EXAM',systemUntil:60,systemStartedAt:0},.5,true);rows.push({width:ui.canvas.width,height:ui.canvas.height,ratio:args[7]/args[8],cx:args[5]+args[7]/2,cy:args[6]+args[8]/2});}host.remove();return rows;});for(const r of effect){assert.equal(r.ratio,4);assert.equal(r.cx,r.width/2);assert.equal(r.cy,r.height/2);}
await page.evaluate(()=>{const {w,a,ui}=fixture;w.match.ended=true;w.match.endElapsed=6;a.score=123;a.assists=2;ui.update(w.snapshot(),a);});const headers=await page.locator('#resultsOverlay th').allTextContents();assert.ok(headers.includes('积分'));assert.ok(!headers.includes('伤害'));assert.deepEqual(errors,[]);console.log('PASS deployment layout, details, chat, results and narrow screen');
}finally{await browser.close();child.kill();await once(child,'exit');}
