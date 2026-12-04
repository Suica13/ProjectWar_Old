import {releaseCatalog} from '../public/editor-model.js';
import fs from 'node:fs';import path from 'node:path';import {spawn,spawnSync} from 'node:child_process';import {once} from 'node:events';import {chromium,firefox} from 'playwright';import assert from 'node:assert/strict';import {identify,startOffline,startTraining} from './browser-helpers.mjs';
const root=path.resolve('tmp/android-asset-test'),java=process.env.JAVA_HOME||JSON.parse(fs.readFileSync('apps/toolchain.local.json')).javaHome;
fs.mkdirSync(root+'/android/content/res',{recursive:true});fs.mkdirSync(root+'/io/projectwar/game',{recursive:true});
fs.writeFileSync(root+'/android/content/res/AssetManager.java','package android.content.res;import java.io.*;public class AssetManager{public InputStream open(String p)throws IOException{return new FileInputStream(new File(System.getProperty("assets"),p));}}');
fs.writeFileSync(root+'/io/projectwar/game/TestServer.java','package io.projectwar.game;public class TestServer{public static void main(String[] args)throws Exception{try(AssetServer server=new AssetServer(new android.content.res.AssetManager())){System.out.println("READY");System.in.read();}}}');
const executable=name=>path.join(java,'bin',name+(process.platform==='win32'?'.exe':''));
const port=Number(process.env.TEST_ASSET_PORT||13451);
assert.ok(Number.isInteger(port)&&port>0&&port<65536);
fs.writeFileSync(root+'/io/projectwar/game/BuildConfig.java',`package io.projectwar.game; final class BuildConfig {static final int ASSET_PORT=${port};}`);
const result=spawnSync(executable('javac'),['-d',root,root+'/android/content/res/AssetManager.java',root+'/io/projectwar/game/TestServer.java',root+'/io/projectwar/game/BuildConfig.java','apps/android/app/src/main/java/io/projectwar/game/AssetServer.java'],{encoding:'utf8'});assert.equal(result.status,0,result.stderr);
const child=spawn(executable('java'),['-Dassets='+path.resolve(process.env.TEST_ASSETS||'build/app-content'),'-cp',root,'io.projectwar.game.TestServer']);await once(child.stdout,'data');
async function tapSelect(page,id) {
 const select=page.locator('#'+id);
 await select.scrollIntoViewIfNeeded();
 const point=await select.evaluate(element=>{
  const r=element.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
  if(document.elementFromPoint(x,y)!==element)throw Error('Select touch target is covered: '+element.id);
  element.addEventListener('pointerdown',e=>element.dataset.testPointer=e.isTrusted?e.pointerType:'synthetic',{once:true});
  return {x,y};
 });
 await page.touchscreen.tap(point.x,point.y);
 await page.keyboard.press('Escape');
 assert.equal(await select.getAttribute('data-test-pointer'),'touch');
}
async function verifyWorldPixels(page) {
 const control=page.locator('#limitWorldPixels');
 const getSurfaces=()=>page.evaluate(()=>{
  const hud=document.getElementById('game'),world=document.getElementById('battleGL');
  const rect=e=>{const {x,y,width,height}=e.getBoundingClientRect();return [x,y,width,height];};
  return {hud:[hud.width,hud.height],world:[world.width,world.height],hudRect:rect(hud),worldRect:rect(world),
   zoom:ProjectWar.camera?.baseZoom,persisted:JSON.parse(localStorage.getItem('projectwar.settings'))?.limitWorldPixels};
 });
 assert.equal(await control.isChecked(),false);
 const initial=await getSurfaces();
 assert.ok(Number.isFinite(initial.zoom));assert.deepEqual(initial.world,initial.hud);
 await control.check();
 const capped=await getSurfaces();
 assert.equal(capped.persisted,true);
 assert.deepEqual(capped.hud,initial.hud);assert.deepEqual(capped.hudRect,initial.hudRect);
 assert.deepEqual(capped.worldRect,initial.worldRect);assert.equal(capped.zoom,initial.zoom);
 assert.ok(capped.world[0]<capped.hud[0]&&capped.world[1]<capped.hud[1]);
 await page.reload();await identify(page);await page.click('#shellSettings');
 assert.equal(await control.isChecked(),true);
 await control.uncheck();
 const restored=await getSurfaces();
 assert.equal(restored.persisted,false);assert.deepEqual(restored.hud,restored.world);
 console.log(JSON.stringify({defaultSurface:initial.world,cappedSurface:capped.world,hud:capped.hud,restored:restored.world}));
}
async function verifySettingsLanguages(page) {
 const language=page.locator('#languageSelect'),row=page.locator('label').filter({has:page.locator('#worldRenderer')});
 await page.tap('#languageSettings');await tapSelect(page,'languageSelect');
 for(const [locale,title] of [['en','Battlefield renderer'],['ja','戦場レンダラー'],['zh-CN','战场渲染器']]){
  await language.selectOption(locale);
  await page.waitForFunction(([id,text])=>document.getElementById(id).closest('label').textContent.includes(text),['worldRenderer',title]);
  assert.ok((await row.textContent()).includes(title));
  const original=await page.evaluate(()=>{
   const node=document.createElement('span');node.translate=false;node.textContent='画面等级';document.body.append(node);
   return new Promise(resolve=>setTimeout(()=>{const kept=node.textContent;node.remove();resolve(kept);},0));
  });
  assert.equal(original,'画面等级');
 }
}
async function verifyTrainingPanel(page) {
 await page.reload();await identify(page);await page.tap('[data-section="lobby"]');
 await startTraining(page,'PVP_HK_01');await page.tap('#trainingControls');
 assert.equal(await page.evaluate(()=>ProjectWar.graphics.simulationThread),'worker');
 await tapSelect(page,'trainingEnemyUnit');await tapSelect(page,'trainingSpawnLocation');
 await page.selectOption('#trainingEnemyUnit','MS_09');await page.tap('#trainingSpawn');
 await page.waitForFunction(()=>ProjectWar.state.actors.some(a=>a.unitId==='MS_09'&&a.team===1));
 const count=await page.evaluate(()=>ProjectWar.state.actors.length);assert.equal(count,5);
 await page.tap('#trainingActivateAll');await page.waitForFunction(()=>ProjectWar.state.actors.filter(a=>a.team===1).every(a=>a.trainingActive));
 await page.tap('#trainingStopAll');await page.waitForFunction(()=>ProjectWar.state.actors.filter(a=>a.team===1).every(a=>!a.trainingActive));
 const row=page.locator('.training-enemies [data-actor]').last();
 await row.getByRole('button',{name:'移除'}).tap();
 await page.waitForFunction(()=>ProjectWar.state.actors.length===4);
 await tapSelect(page,'trainingPlayerUnit');await page.selectOption('#trainingPlayerUnit','MS_06F');await page.tap('#trainingSwitch');
 await page.waitForFunction(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId)?.unitId==='MS_06F');
 console.log('PASS training worker switch, spawn, enable, stop and remove through touch controls');
}
let browser;
try{
 const url='http://127.0.0.1:'+port;
 const game=await fetch(url+'/game.js');
 assert.equal(game.headers.get('content-type'),'text/javascript');
 assert.match(await game.text(),/window\.ProjectWar/);
 const missing=await fetch(url+'/missing');
 assert.equal(missing.status,404);await missing.text();
 const denied=await fetch(url+'/',{method:'POST'});
 assert.equal(denied.status,403);await denied.text();
 browser=process.env.TEST_BROWSER==='firefox'?await firefox.launch({headless:true}):await chromium.launch({executablePath:process.env.BENCH_CHROMIUM||(process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined),args:process.env.BENCH_SOFTWARE_GPU==='1'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[],headless:true});const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,...(process.env.TEST_BROWSER==='firefox'?{}:{isMobile:true}),deviceScaleFactor:2});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(url);
 try{await identify(page);}catch(error){
  const boot=await page.evaluate(()=>({notice:document.getElementById('notice')?.textContent,
   ready:document.readyState,game:!!window.ProjectWar,launch:document.getElementById('launch')?.textContent}));
  throw new Error('Packaged page did not load: '+JSON.stringify({boot,errors}),{cause:error});
 }
 const released=releaseCatalog(JSON.parse(fs.readFileSync('public/assets/rgm79.json','utf8')));assert.deepEqual(await page.evaluate(async()=>{const m=await import('/catalog.js');return m.UNIT_IDS;}),[released.unit.id,...Object.keys(released.roster)]);
 await startOffline(page,1);try{await page.waitForFunction(()=>ProjectWar.state?.match.phase==='active',null,{timeout:60000});}
 catch(error){
  const info=await page.evaluate(()=>({phase:ProjectWar.state?.match?.phase,gameTime:ProjectWar.state?.time,
   backend:ProjectWar.graphics.backend,simThread:ProjectWar.graphics.simulationThread,
   notice:document.getElementById('notice')?.textContent,dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.id)}));
  throw new Error('Packaged battle did not start: '+JSON.stringify({info,errors}),{cause:error});
 }
 assert.equal(await page.evaluate(()=>ProjectWar.graphics.backend),'webgl');assert.equal(await page.evaluate(()=>ProjectWar.graphics.simulationThread),'worker');fs.mkdirSync('tmp/verification',{recursive:true});await page.screenshot({path:'tmp/verification/android-content.png'});await page.click('#menuButton');
 await tapSelect(page,'graphicsQuality');
 await tapSelect(page,'musicSelect');
 if(process.env.TEST_RENDERER==='1'){
  const renderer=page.locator('#worldRenderer'),trim=page.locator('#trimSprites');
  await tapSelect(page,'worldRenderer');
  assert.equal(await trim.isChecked(),false);await trim.check();
  await renderer.selectOption('canvas');
  await page.waitForFunction(()=>ProjectWar.graphics.backend==='canvas2d'&&document.getElementById('battleGL').hidden);
  await page.waitForTimeout(250);
  await renderer.selectOption('webgl');
  await page.waitForFunction(()=>ProjectWar.graphics.backend==='webgl'&&!document.getElementById('battleGL').hidden);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('projectwar.settings')).trimSprites),true);
  await trim.uncheck();
 }
 if(process.env.TEST_WORLD_PIXELS==='1')await verifyWorldPixels(page);
 if(process.env.TEST_LANGUAGES==='1')await verifySettingsLanguages(page);
 if(process.env.TEST_TRAINING==='1')await verifyTrainingPanel(page);
 assert.deepEqual(errors,[]);
 console.log('PASS Android Java resource transport, HTTP validation, release catalog and touch targets for graphics and music in a mobile-emulated WebGL/Worker battle');
}finally{if(browser)await browser.close();child.stdin.end('\n');await once(child,'exit');}
