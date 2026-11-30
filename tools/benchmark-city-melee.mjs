import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {chromium} from 'playwright';
const root=process.cwd(),tag=process.argv[2]||'current';
const server=http.createServer((req,res)=>{let url=new URL(req.url,'http://localhost').pathname;if(url==='/'){res.end('<canvas id="c" width="1920" height="1080"></canvas>');return;}if(url.startsWith('/assets/'))url='/public'+url;const file=path.resolve(root,'.'+url);if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}res.setHeader('Content-Type',url.endsWith('.js')?'text/javascript':url.endsWith('.json')?'application/json':'application/octet-stream');try{res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const page=await browser.newPage({viewport:{width:1920,height:1080}});await page.goto('http://127.0.0.1:'+server.address().port);
const session=await page.context().newCDPSession(page);await session.send("Emulation.setCPUThrottlingRate",{rate:Number(process.env.BENCH_THROTTLE)||1});await session.send("Profiler.enable");await session.send("Profiler.start");
const result=await page.evaluate(async({useLOD,mobile,throttle})=>{
 const {World}=await import('/public/simulation.js'),{loadImages}=await import('/public/skeleton.js'),{drawEnvironmentActor,drawEnvironmentShadows}=await import('/public/actor-composite.js'),{BattleGL}=await import('/public/battle-gl.js');
 const data=await(await fetch('/assets/rgm79.json')).json();data.roster={RGM_79_G:data.roster.RGM_79_G,MS_06F:data.roster.MS_06F,MS_09:data.roster.MS_09};

 const {NEWCITY_MAP}=await import('/public/newcity-map.js'),{loadBattleMap,drawBattleMap}=await import('/public/battle-map.js'),{drawTreeCanopies,aboveTreeCanopy}=await import('/public/map-chunks.js');
 data.battleMap=NEWCITY_MAP;const images=await loadImages(data),terrain=await loadBattleMap(data.battleMap);
 let seed=123;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const {CombatEffects,loadEffects,drawProjectile}=await import('/public/effects.js'),{ProjectileTrails}=await import('/public/projectile-trails.js');const fxImages=await loadEffects(data),effects=new CombatEffects(data,fxImages,{play(){},dryFire(){}}),trails=new ProjectileTrails(data,fxImages);
 const world=new World(data,false,data.battleMap);world.aiSeed=123;world.profileAI={};world.finishMatch=()=>{};
 const actors=Array.from({length:50},(_,i)=>{const a=world.add('bench'+i,i!==0,data.battleMap.width/2+(i%10-5)*110,data.battleMap.height/2+(Math.floor(i/10)-3)*110,'RGM_79_G');a.team=i%2;a.hp=1e9;return a;});
 const c=document.createElement('canvas');c.width=1920;c.height=1080;document.body.append(c);const ctx=new BattleGL(c,{mobile}),gpu=[],rows=[],times=[],sim=[],render=[],frames=[];let last;
 for(let frame=0;frame<480;frame++){
 await new Promise(requestAnimationFrame);const now=performance.now();if(frame>60)frames.push(now-last);last=now;
 const start=performance.now();world.step(1/60);const middle=performance.now();
 ctx.beginFrame();ctx.save();const bx=data.battleMap.width/2-960+Math.sin(frame/100)*400,by=data.battleMap.height/2-540;ctx.translate(-bx,-by);
 const bounds={x:bx,y:by,width:1920,height:1080};const snapshot=world.snapshot({local:true});effects.ingest(snapshot.events,world.time,actors[0],false);drawBattleMap(ctx,data.battleMap,terrain,snapshot.buildings,bounds);effects.drawGround(ctx,actors,world.time);
 const {renderInterest}=await import('/public/render-interest.js');const visible=renderInterest(actors,actors[0],bounds,world.time,useLOD);
 const gpuShadows=drawEnvironmentShadows(ctx,data,images,visible,world.time,2.6,true,actors[0]);
 for(const air of [false,true]){if(air)drawTreeCanopies(ctx,data.battleMap,terrain,bounds);for(const a of visible)if(aboveTreeCanopy(a)===air)drawEnvironmentActor(ctx,data,images,a,world.time,2.6,true,actors[0],false);}
 trails.draw(ctx,world.projectiles,world.time,0,true);for(const p of world.projectiles)drawProjectile(ctx,data,fxImages,p,0,true);effects.draw(ctx,actors,world.time,actors[0],false,()=>true,true);
 ctx.restore();ctx.endFrame();if(frame>60){gpu.push({...ctx.stats});sim.push(middle-start);render.push(performance.now()-middle);times.push(performance.now()-start);}
 }
 const stats=v=>{v.sort((a,b)=>a-b);return {mean:+(v.reduce((a,b)=>a+b,0)/v.length).toFixed(2),p95:+v[Math.floor(v.length*.95)].toFixed(2),max:+v.at(-1).toFixed(2)};};
 rows.push({mobile,throttle,gpu:{uploads:stats(gpu.map(x=>x.uploads)),drawCalls:stats(gpu.map(x=>x.drawCalls)),quads:stats(gpu.map(x=>x.quads))},map:'city',ai:49,frames:480,aiProfile:world.profileAI,simulationMs:stats(sim),renderMs:stats(render),cpuMs:stats(times),frameMs:stats(frames)});
 return {userAgent:navigator.userAgent,rows};},{useLOD:process.env.RENDER_LOD!=='0',mobile:process.env.BENCH_MOBILE==='1',throttle:Number(process.env.BENCH_THROTTLE)||1});
const {profile}=await session.send('Profiler.stop');const counts=new Map();for(const id of profile.samples||[])counts.set(id,(counts.get(id)||0)+1);result.hotspots=profile.nodes.map(n=>({name:n.callFrame.functionName,url:n.callFrame.url,line:n.callFrame.lineNumber,samples:counts.get(n.id)||0})).sort((a,b)=>b.samples-a.samples).slice(0,15);
fs.mkdirSync('tmp/performance',{recursive:true});fs.writeFileSync('tmp/performance/melee-'+tag+'.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();await new Promise(r=>server.close(r));}

