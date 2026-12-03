import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {chromium} from 'playwright';
const root=process.cwd(),tag=process.argv[2]||'current',counts=(process.env.BENCH_COUNTS||'30,60').split(',').map(Number);
const server=http.createServer((req,res)=>{let url=new URL(req.url,'http://localhost').pathname;if(url==='/'){res.end('<canvas id="c" width="1920" height="1080"></canvas>');return;}if(url.startsWith('/assets/'))url='/public'+url;const file=path.resolve(root,'.'+url);if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}res.setHeader('Content-Type',url.endsWith('.js')?'text/javascript':url.endsWith('.json')?'application/json':'application/octet-stream');try{res.end(fs.readFileSync(file));}catch{res.writeHead(404).end();}});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const page=await browser.newPage({viewport:{width:1920,height:1080}});if(process.env.BENCH_SOURCE)await page.route(/\/public\/[^/]+\.js$/,async route=>{const file=path.join(process.env.BENCH_SOURCE,new URL(route.request().url()).pathname.split('/').at(-1));if(fs.existsSync(file))await route.fulfill({contentType:'text/javascript',body:fs.readFileSync(file,'utf8')});else await route.continue();});await page.goto('http://127.0.0.1:'+server.address().port);
const result=await page.evaluate(async({counts})=>{
 const {World}=await import('/public/simulation.js'),{loadImages}=await import('/public/skeleton.js'),{drawEnvironmentActor,drawEnvironmentShadows}=await import('/public/actor-composite.js'),{BattleGL}=await import('/public/battle-gl.js');
 const data=await(await fetch('/assets/rgm79.json')).json();data.roster={RGM_79_G:data.roster.RGM_79_G,MS_06F:data.roster.MS_06F,MS_09:data.roster.MS_09};
 const images=await loadImages(data),world=new World(data,false);const ids=[data.unit.id,...Object.keys(data.roster)];
 const actors=Array.from({length:Math.max(...counts)},(_,i)=>{const a=world.add('bench'+i,false,160+i%10*165,150+Math.floor(i/10)*145,ids[i%ids.length]);return Object.assign(a,{moving:true,boosting:i%2===0,boostAge:2,moveAngle:0,elevation:1});});
 const stats=v=>{v.sort((a,b)=>a-b);return {mean:+(v.reduce((a,b)=>a+b,0)/v.length).toFixed(2),p95:+v[Math.floor(v.length*.95)].toFixed(2)};};const rows=[];
 for(const backend of ['webgl','canvas']){const c=document.createElement('canvas');c.width=1920;c.height=1080;const ctx=backend==='webgl'?new BattleGL(c):c.getContext('2d');
 for(const count of counts)for(const shadows of [false,true]){const times=[],intervals=[],uploads=[],draws=[];let last;
 for(let frame=0;frame<55;frame++){await new Promise(requestAnimationFrame);const now=performance.now(),t=frame/60;if(frame>10)intervals.push(now-last);last=now;const start=performance.now();if(ctx.beginFrame)ctx.beginFrame();else ctx.clearRect(0,0,1920,1080);
 for(let i=0;i<count;i++)actors[i].angle=Math.sin(t*.8+i)*.5;
 const gpuShadows=shadows&&drawEnvironmentShadows(ctx,data,images,actors.slice(0,count),t,2.6,true,actors[0]);
 for(let i=0;i<count;i++){drawEnvironmentActor(ctx,data,images,actors[i],t,2.6,true,actors[0],shadows&&!gpuShadows);}
 if(ctx.endFrame)ctx.endFrame();if(frame>10){times.push(performance.now()-start);uploads.push(ctx.stats?.uploads||0);draws.push(ctx.stats?.drawCalls||0);}}
 rows.push({backend,count,shadows,cpuMs:stats(times),frameMs:stats(intervals),uploads:stats(uploads),drawCalls:stats(draws)});
 }if(ctx.gl)ctx.gl.getExtension('WEBGL_lose_context')?.loseContext();}
 return {userAgent:navigator.userAgent,rows};},{counts});
fs.mkdirSync('tmp/performance',{recursive:true});fs.writeFileSync('tmp/performance/crowd-'+tag+'.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}finally{await browser.close();await new Promise(r=>server.close(r));}
