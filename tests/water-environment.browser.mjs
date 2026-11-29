
import {spawn} from 'node:child_process';import {once} from 'node:events';import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify,startTraining} from './browser-helpers.mjs';
const server=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});const[log]=await once(server.stdout,'data'),port=String(log).match(/:(\d+)/)[1],browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:800}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='warning')console.log(m.text());});
 await page.goto('http://127.0.0.1:'+port+(process.argv.includes('--canvas')?'/?renderer=canvas':''));await identify(page);
 await page.evaluate(async()=>{const {World}=await import('/simulation.js');const step=World.prototype.step;World.prototype.step=function(dt){window.testWorld=this;return step.call(this,dt);};});
 await page.click('#openTraining');assert.equal(await page.locator('#trainingMapPicker [data-map]').count(),6);await page.locator('#trainingMapPicker .cancel').click();
 await startTraining(page,'WATER_TEST');await page.waitForFunction(()=>window.testWorld);
 assert.equal(await page.evaluate(()=>ProjectWar.data.battleMap.id),'WATER_TEST');
 await page.evaluate(()=>{const a=testWorld.actors.get(ProjectWar.playerId);a.x=1500;a.y=600;a.elevation=0;});
 await page.waitForFunction(()=>ProjectWar.presentation.underwater===true);
 await page.waitForFunction(()=>ProjectWar.presentation.waterFilterHz<1200);
 await page.screenshot({path:'tmp/verification/water-underwater.png'});
 await page.evaluate(()=>{const a=testWorld.actors.get(ProjectWar.playerId);a.x=500;a.y=600;});
 await page.waitForFunction(()=>ProjectWar.presentation.underwater===false);
 assert.ok(await page.evaluate(()=>ProjectWar.presentation.waterSplashes)>0);
 await page.waitForFunction(()=>ProjectWar.presentation.waterFilterHz>18000);
 // Directly exercise GPU post-processing and state restoration even on software fallback hosts.
 const gpu=await page.evaluate(async()=>{const {BattleGL}=await import('/battle-gl.js');const c=document.createElement('canvas');c.width=320;c.height=200;const g=new BattleGL(c);const log=[];for(const t of [1,2,null]){g.beginFrame();log.push(['begin',g.gl.getError()]);g.fillStyle='#336688';g.fillRect(0,0,320,200);g.endFrame(t);log.push(['end',t,g.gl.getError()]);}return log;});assert.ok(gpu.every(x=>x.at(-1)===0));
 const routing=await page.evaluate(async()=>{const {BattleAudio,audioPath}=await import('/audio.js');const sound={file:'test-world'},warning={file:'test-system'},voice={file:'test-cv',channel:'voice'};const audio=new BattleAudio({audio:{warning}});audio.context=new AudioContext();await audio.context.resume();audio.worldFilter=audio.context.createBiquadFilter();audio.worldFilter.connect(audio.context.destination);audio.setUnderwater(true);const routed=[];const make=audio.context.createStereoPanner.bind(audio.context);audio.context.createStereoPanner=()=>{const p=make(),connect=p.connect.bind(p);p.connect=target=>{routed.push(target===audio.worldFilter?'water':'direct');return connect(target);};return p;};for(const s of [sound,warning,voice]){audio.buffers.set(audioPath(s.file),audio.context.createBuffer(1,128,44100));audio.play(s,{x:0,y:0},null);}await audio.context.close();return routed;});assert.deepEqual(routing,['water','direct','direct']);
 const composite=await page.evaluate(async()=>{
 const {drawEnvironmentActor}=await import('/actor-composite.js'),{loadImages}=await import('/skeleton.js');
 const data={...ProjectWar.data,roster:{},battleMap:{waterRegions:[{x:0,y:0,width:500,height:500}]}};const images=await loadImages(data);const a={...testWorld.actors.get(ProjectWar.playerId),id:'pixel-test',x:192,y:192,elevation:-5,boosting:false,moving:false,entryActive:false,entryLandedAt:null};
 const c=document.createElement('canvas');c.width=c.height=384;const ctx=c.getContext('2d');
 const render=(viewer,shadows=false)=>{ctx.clearRect(0,0,384,384);drawEnvironmentActor(ctx,data,images,a,10,2.6,false,viewer,shadows);const p=ctx.getImageData(0,0,384,384).data;let alpha=0,color=0,total=0;for(let i=0;i<p.length;i+=4){total+=p[i+3];alpha=Math.max(alpha,p[i+3]);if(p[i+3]>50)color=Math.max(color,p[i],p[i+1],p[i+2]);}return {alpha,color,total};};
 const wet=render(a),wetShadow=render(a,true),cross=render({...a,elevation:1},true);a.elevation=1;const above=render({...a,elevation:-5},true);return {wet,wetShadow,cross,above};
 });assert.ok(composite.wetShadow.total>composite.wet.total);assert.ok(composite.wet.alpha>=160&&composite.wet.alpha<=164);assert.ok(composite.cross.alpha>=94&&composite.cross.alpha<=99);assert.ok(composite.cross.color<20);assert.ok(composite.above.alpha>=94&&composite.above.alpha<=99);assert.ok(composite.above.color<20);
 assert.deepEqual(errors,[]);console.log('PASS water training selection, water audio enter/exit, splashes, GPU distortion and restoration');
}finally{await browser.close();server.kill();await once(server,'exit');}
