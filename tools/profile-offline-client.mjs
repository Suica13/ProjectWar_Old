import {attachSpriteBounds} from './build-sprite-bounds.mjs';
import {summarizeSlowProfiles,installLongDrawProfiler} from './profile-long-draws.mjs';
import {installGpuStageProfiler,insertGpuStages} from './profile-gpu-stages.mjs';
import {releaseCatalog} from '../public/editor-model.js';
import {spawn} from 'node:child_process';import {once} from 'node:events';import fs from 'node:fs';import {chromium,firefox} from 'playwright';import {identify,startOffline,startTraining} from '../tests/browser-helpers.mjs';
const gpuStages=process.env.BENCH_GPU_STAGES==='1';
if(gpuStages&&process.env.BENCH_STATS==='1')throw Error('GPU stage timing and the performance overlay use the same query target');
const baseline=process.env.BENCH_SOURCE,tag=process.argv[2]||'current',throttle=Number(process.env.BENCH_THROTTLE)||1,count=Number(process.env.BENCH_COUNT)||50,duration=Number(process.env.BENCH_DURATION)||8000,scenario=process.env.BENCH_SCENARIO||'dense',mixed=process.env.BENCH_MIXED==='1';
const released=process.env.BENCH_RELEASE==='1'?releaseCatalog(JSON.parse(fs.readFileSync('public/assets/rgm79.json','utf8'))):null;
if(released&&process.env.BENCH_SPRITE_BOUNDS!=='0')attachSpriteBounds(released,'public/assets');
const child=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});const [log]=await once(child.stdout,'data'),port=String(log).match(/:(\d+)/)[1];
const gecko=process.env.BENCH_BROWSER==='firefox';const browser=gecko?await firefox.launch({headless:true}):await chromium.launch({executablePath:process.env.BENCH_CHROMIUM || (process.platform==='win32'?'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe':undefined),args:process.env.BENCH_SOFTWARE_GPU==='1'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[],headless:true});
const desktop=process.env.BENCH_DESKTOP==='1';
const outputDirectory='tmp/performance';
fs.mkdirSync(outputDirectory,{recursive:true});
const checkpointFile=outputDirectory+'/'+tag+'-minutes.jsonl';
if(duration>=60000)fs.writeFileSync(checkpointFile,'');
try{const page=await browser.newPage({viewport:desktop?{width:1920,height:1080}:{width:844,height:390},hasTouch:!desktop,deviceScaleFactor:Number(process.env.BENCH_DPR)||1}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());else if(m.text().startsWith('SOAK ')){
 fs.appendFileSync(checkpointFile,m.text().slice(5)+'\n');
 console.log(m.text());
}});
if(process.env.BENCH_LONG_FRAMES==='1'||scenario==='arena')await page.addInitScript(()=>{
 const supported=PerformanceObserver.supportedEntryTypes.includes('long-animation-frame');
 const diagnostics={supported,start:Infinity,count:0,worst:[]};
 window.longFrames=diagnostics;
 if(!supported)return;
 new PerformanceObserver(list=>{
  for(const f of list.getEntries()){
   if(f.startTime<diagnostics.start)continue;
   diagnostics.count++;
   const scripts=f.scripts.map(s=>({source:s.sourceURL?.split('/').at(-1),fn:s.sourceFunctionName,
    invoker:s.invoker,duration:s.duration,forcedLayout:s.forcedStyleAndLayoutDuration,pause:s.pauseDuration}));
   diagnostics.worst.push({at:f.startTime-diagnostics.start,duration:f.duration,blocking:f.blockingDuration,
    renderStart:f.renderStart?f.renderStart-f.startTime:null,scripts});
   diagnostics.worst.sort((a,b)=>b.duration-a.duration);
   diagnostics.worst.length=Math.min(12,diagnostics.worst.length);
  }
 }).observe({type:'long-animation-frame'});
});
const longDraws=process.env.BENCH_LONG_DRAWS==='1';
if(longDraws)await page.addInitScript(installLongDrawProfiler);
if(gpuStages)await page.addInitScript(installGpuStageProfiler);
if(released)await page.route('**/assets/rgm79.json',route=>route.fulfill({contentType:'application/json',body:JSON.stringify(released)}));
await page.addInitScript(()=>{let seed=123;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);window.paintCount=0;window.renderTotal=0;window.stageTimes={};window.stageStart=0;window.markStage=name=>{const now=performance.now();const s=stageTimes[name]??={ms:0,count:0};s.ms+=now-stageStart;s.count++;window.slowDrawProbe?.mark(name,now);stageStart=now;};});
await page.context().route(/\/[^/]+\.js(?:\?.*)?$/,async route=>{const name=new URL(route.request().url()).pathname.split('/').at(-1),file=((process.env.BENCH_OVERRIDE&&fs.existsSync(process.env.BENCH_OVERRIDE+'/'+name))?process.env.BENCH_OVERRIDE:baseline||'public')+'/'+name;if(!fs.existsSync(file)){await route.continue();return;}let source=fs.readFileSync(file,'utf8');
// Concentrated load fixture: run normal AI and attacks, and steer a bot back to
// its deployment area after a chase. Ordinary dense/spread scenarios are unrestricted.
if(name==='simulation.js'&&scenario==='arena'){
 const decision='this.input(a.id, botInput(this, a, data));';
 if(!source.includes(decision))throw Error('Cannot apply the benchmark-only movement boundary');
 source=source.replace(decision,`const action=botInput(this,a,data);
   const homeX=a.spawnX-a.x,homeY=a.spawnY-a.y,homeDistance=Math.hypot(homeX,homeY);
   if(homeDistance>200){action.x=homeX/homeDistance;action.y=homeY/homeDistance;action.boost=false;}
   this.input(a.id,action);`);
}
if(longDraws&&name==='actor-composite.js'){
 const signature='function shadowStamp(data,images,a,time){';
 if(!source.includes(signature))throw Error('Cannot instrument the shadow stamp');
 source=source.replace(signature,'function measuredShadowStamp(data,images,a,time){');
 source+='\nfunction shadowStamp(data,images,a,time){const start=performance.now();try{return measuredShadowStamp(data,images,a,time);}finally{window.slowDrawProbe?.markShadowStamp(start,a);}}';
}
if(name==='simulation-worker.js')source+='\nself.__profileWorkerVariant='+JSON.stringify(baseline||'working-tree')+';';
if(released&&name==='catalog.js')source=source.replace(/export const UNIT_IDS = \[[\s\S]*?\];/,'export const UNIT_IDS = '+JSON.stringify([released.unit.id,...Object.keys(released.roster)])+';');
if(released&&name==='unit-editor.js')source='export function mountUnitEditor(){};export function renderWeaponLibrary(){};export const isDeveloperBuild=()=>false;';
if(name==='game.js'){
 if(gpuStages)source=insertGpuStages(source);
 if(longDraws){
  const boundary='  const gpuShadows=';
  if(!source.includes(boundary))throw Error('Cannot locate the shadow pass');
  source=source.replace(boundary,"  markStage('ground particles and shadow setup');\n"+boundary);
 }
 source=source.replace('function drawWorld(', 'function measuredDrawWorld(');
 if(!source.includes('stats.onscreenActors')){
  const bandLoop='  for(const band of [0,1,2]) {',submit='    meleeTrails.draw(ctx,data,images,a,';
  if(!source.includes(bandLoop)||!source.includes(submit))throw Error('Cannot instrument visible actor centers for '+file);
  source=source.replace(bandLoop,'  if(gpu)battleGL.stats.onscreenActors=0;\n'+bandLoop)
   .replace(submit,'    if(gpu&&inPresentationView(a,bounds))battleGL.stats.onscreenActors++;\n'+submit);
 }
 for(const [needle,label]of [['  drawBattleMap(ctx, data.battleMap, mapCanvas, state.buildings, bounds);','setup'],['  effects.drawGround(ctx,visibleActors,time,visible);','map and interest'],['  const visibleProjectiles =','ground and shadows'],['  projectileTrails.draw(','units'],['  if(settings.debug)for','projectiles/effects'],['  if(settings.particles)flightAirflow.draw','gpu flush'],['  drawMotionFeedback(ctx, me, time','hud canvas']]){const at=source.indexOf(needle);if(at>=0)source=source.slice(0,at)+`  markStage('${label}');\n`+source.slice(at);}
 source+='\nfunction drawWorld(...args){const t=performance.now();stageStart=t;window.slowDrawProbe?.startFrame(t);try{return measuredDrawWorld(...args);}finally{const now=performance.now();window.slowDrawProbe?.end(now);paintCount++;renderTotal+=now-t;}}';
 source=source.replace('  localWorld.beginIntro();',`  const me=localWorld.actors.get(id);for(const a of [...localWorld.actors.values()])if(a.id!==id)localWorld.actors.delete(a.id);
  localWorld.equip(me,{unit:'RGM_79_G'});me.x=localWorld.map.width/2;me.y=localWorld.map.height/2;me.hp=1e9;me.awaitingSortie=false;me.entryActive=false;me.entryStartedAt=null;me.dead=0;
  const roster=${mixed?JSON.stringify(['RGM_79_G','MS_06F','MS_09','RX_77_2','MS_07B','MS_14A','EMS_10','RX_79_G','RX_75_MP']):"['RGM_79_G']"}.filter(id=>localWorld.data.roster[id]);
  for(let i=1;i<${count};i++){
    const gridRows=Math.ceil(Math.sqrt(${count}/2)),side=i%2?1:-1,index=Math.floor(i/2);
    const x=${scenario==='arena'?'side*(200+Math.floor(index/gridRows)*95)':`(i%7-3)*${scenario==='spread'?700:100}`};
    const y=${scenario==='arena'?'(index%gridRows-(gridRows-1)/2)*95':`(Math.floor(i/7)-3)*${scenario==='spread'?700:100}`};
    const a=localWorld.add('stress'+i,true,me.x+x,me.y+y,roster[i%roster.length]);a.team=i%2;${process.env.BENCH_LIVE==='1'?"a.deploymentRoster=Array.from({length:4},(_,j)=>({unit:roster[(i+j)%roster.length]}));":"a.hp=1e9;a.en=1e9;"}}
  ${process.env.BENCH_LIVE==='1'?"localWorld.match.factionRules={factionRestriction:false};":""}localWorld.match.phase='active';localWorld.match.remaining=${duration>500000?3600:600};localWorld.match.actionStartedAt=-10;localWorld.match.gauge=[1e9,1e9];localWorld.aiSeed=123;`);
}
await route.fulfill({contentType:'text/javascript',body:source});});
await page.goto('http://127.0.0.1:'+port+(process.env.BENCH_MAIN==='1'?'/?simulation=main':''));await identify(page);await page.evaluate(async quality=>{const {settings}=await import('/settings.js');settings.graphicsQuality=quality;},process.env.BENCH_QUALITY||'high');if(process.env.BENCH_STATS==='1')await page.evaluate(async()=>{(await import('/settings.js')).settings.performanceStats=true;});
if(scenario==='training-idle'){
 if(count<4||count>31)throw Error('Training accepts 4 to 31 actors including the player');
 await page.click('[data-section="lobby"]');
 await startTraining(page);
 await page.click('#trainingControls');
 await page.locator('#trainingSpawn').evaluate((button,count)=>{
   for(let n=4;n<count;n++)button.click();
 },count);
 await page.locator('#trainingPanel').evaluate(dialog=>dialog.close());
}else await startOffline(page,0);
await page.waitForFunction(n=>ProjectWar.state?.actors.length===n,count);await page.locator('#viewport').hover();await page.mouse.wheel(0,3000);await page.waitForTimeout(2000);
const cdp=gecko?null:await page.context().newCDPSession(page);if(cdp)await cdp.send('Emulation.setCPUThrottlingRate',{rate:throttle});else if(throttle!==1||process.env.BENCH_PROFILE)throw Error('Firefox benchmark requires native CPU without CDP profiling');
if(process.env.BENCH_PROFILE){await cdp.send('Performance.enable');await cdp.send('Profiler.enable');await cdp.send('Profiler.start');}
await page.waitForTimeout(500);await page.waitForFunction(()=>ProjectWar.state.time>=5);
const result=await page.evaluate(async ({duration,cycleView})=>{
 paintCount=renderTotal=0;stageTimes={};window.benchGpu?.reset();window.slowDrawProbe?.begin();
 const start=performance.now(),sim=ProjectWar.state.time,frames=[],samples=[];
 if(window.longFrames)window.longFrames.start=start;
 const initialUnits=new Map(ProjectWar.state.actors.map(a=>[a.id,a.unitId]));
 const percentile=(sorted,p)=>sorted[Math.ceil(sorted.length*p)-1];
 let last=start,sampleAt=start,viewAt=start,minuteAt=start,minutePaint=0,minuteFrame=0;
 let changedUnits=0,deadSamples=0;
 while(performance.now()-start<duration){
  await new Promise(requestAnimationFrame);
  const now=performance.now();frames.push(now-last);last=now;
  if(cycleView&&now-viewAt>=30000){
   const near=Math.floor((now-start)/30000)%2;
   document.getElementById('game').dispatchEvent(new WheelEvent('wheel',{deltaY:near?-3000:3000,bubbles:true,cancelable:true}));
   viewAt=now;
  }
  if(now-sampleAt<1000)continue;
  let alive=0;
  for(const a of ProjectWar.state.actors){
   if(a.hp>0)alive++;else deadSamples++;
   if(initialUnits.get(a.id)!==a.unitId){changedUnits++;initialUnits.set(a.id,a.unitId);}
  }
  const sample={alive,wall:(now-start)/1000,simulation:ProjectWar.state.time,
   heap:performance.memory?.usedJSHeapSize,graphics:ProjectWar.graphics};
  samples.push(sample);sampleAt=now;
  if(now-minuteAt>=60000){
   const slice=frames.slice(minuteFrame).sort((a,b)=>a-b);
   console.log('SOAK '+JSON.stringify({elapsed:(now-start)/1000,seconds:(now-minuteAt)/1000,frames:paintCount-minutePaint,
    p95:percentile(slice,.95),p99:percentile(slice,.99),sample,changedUnits,deadSamples,slowestDraw:window.slowDrawProbe?.results()[0]}));
   minuteAt=now;minuteFrame=frames.length;minutePaint=paintCount;
  }
 }
 frames.sort((a,b)=>a-b);
 const wallSeconds=(last-start)/1000;
 return {samples,changedUnits,deadSamples,stages:stageTimes,wallSeconds,simulationSeconds:ProjectWar.state.time-sim,
  presentations:paintCount,fps:paintCount/wallSeconds,renderMeanMs:renderTotal/paintCount,
  p99FrameMs:percentile(frames,.99),p95FrameMs:percentile(frames,.95),
  graphics:ProjectWar.graphics,actors:ProjectWar.state.actors.length,camera:ProjectWar.camera,gpuStages:window.benchGpu?.data(),longFrames:window.longFrames,slowDraws:window.slowDrawProbe?.results()};
},{duration,cycleView:process.env.BENCH_CAMERA==='1'});
if(result.graphics.simulationThread==='worker'){
 const worker=page.workers().find(w=>new URL(w.url()).pathname.endsWith('/simulation-worker.js'));
 result.workerVariant=worker&&await worker.evaluate(()=>self.__profileWorkerVariant);
 if(result.workerVariant!==(baseline||'working-tree'))throw Error('Simulation worker source did not match benchmark variant');
}
if(process.env.BENCH_PROFILE){const {profile}=await cdp.send('Profiler.stop');
 const {metrics}=await cdp.send('Performance.getMetrics');
 const nav=metrics.find(metric=>metric.name==='NavigationStart');
 if(result.slowDraws&&nav)result.slowProfiles=summarizeSlowProfiles(profile,nav.value,result.slowDraws);
 const counts=new Map();for(const id of profile.samples||[])counts.set(id,(counts.get(id)||0)+1);result.hotspots=profile.nodes.map(n=>({name:n.callFrame.functionName,url:n.callFrame.url,line:n.callFrame.lineNumber+1,samples:counts.get(n.id)||0})).sort((a,b)=>b.samples-a.samples).slice(0,30);}
result.viewport=page.viewportSize();
if(process.env.BENCH_STATS==='1'){
 result.overlay=await page.locator('#battlePerformance').innerText();
 if(!result.overlay.includes('P95')||!result.overlay.includes('Sim '))throw Error('Performance diagnostics missing');
}
result.liveCombat=process.env.BENCH_LIVE==='1';result.cameraCycles=process.env.BENCH_CAMERA==='1';result.override=process.env.BENCH_OVERRIDE||null;result.releasedUnits=released?1+Object.keys(released.roster).length:null;result.browser=gecko?'firefox':'chromium';result.environment=await page.evaluate(()=>{const gl=document.getElementById('battleGL')?.getContext('webgl'),info=gl?.getExtension('WEBGL_debug_renderer_info');return {userAgent:navigator.userAgent,devicePixelRatio,canvas:{width:document.getElementById('battleGL')?.width,height:document.getElementById('battleGL')?.height},gpu:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):gl?.getParameter(gl.RENDERER)};});result.simulationSpeed=result.simulationSeconds/result.wallSeconds;result.baseline=baseline||'working-tree';result.throttle=throttle;result.scenario=scenario;result.mixed=mixed;result.quality=process.env.BENCH_QUALITY||'high';result.errors=errors;fs.mkdirSync('tmp/performance',{recursive:true});fs.writeFileSync('tmp/performance/offline-'+tag+'.json',JSON.stringify(result,null,2));console.log(JSON.stringify({...result,samples:result.samples.length}));
}finally{await browser.close();child.kill();await once(child,'exit');}
