import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {chromium,firefox} from 'playwright';
const server=http.createServer((req,res)=>{if(req.url==='/'){res.end('<title>Worker regression</title>');return;}const file=path.resolve('public','.'+new URL(req.url,'http://local').pathname);res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'application/json');fs.createReadStream(file).on('error',()=>res.end()).pipe(res);});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=process.env.TEST_BROWSER==='firefox'?await firefox.launch({headless:true}):await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
const result=await page.evaluate(async()=>{
 const {World}=await import('/simulation.js'),{WorkerWorld}=await import('/worker-world.js'),{NEWCITY_MAP}=await import('/newcity-map.js');const data=await(await fetch('/assets/rgm79.json')).json();
 const world=new World(data,false,NEWCITY_MAP);const a=world.add('pilot',false,400,400,'RGM_79_G');a.hp=0;a.dead=0;a.awaitingSortie=true;a.deploymentRoster=[{unit:'MS_06F'}];world.match.phase='active';world.match.training=true;
 const remote=new WorkerWorld(world),wait=async predicate=>{const start=performance.now();while(!predicate()){if(performance.now()-start>10000)throw Error('worker timeout');await new Promise(r=>setTimeout(r,10));remote.snapshot();}};
 await wait(()=>remote.latest.time>0);const deployed=await remote.deploy('pilot',{unit:'MS_06F'},'base');if(!deployed)throw Error('reserve deployment failed');await wait(()=>remote.latest.actors[0].hp>0&&!remote.latest.actors[0].entryActive);const before=remote.latest.actors[0].x;
 remote.input('pilot',{x:1,y:0,aim:0,slot:1});await wait(()=>remote.latest.actors[0].x>before+15);remote.input('pilot',{x:0,y:0,aim:0,slot:1});
 remote.worker.postMessage({type:'pause',value:true});await new Promise(r=>setTimeout(r,120));remote.snapshot();const paused=remote.latest.time;await new Promise(r=>setTimeout(r,180));remote.snapshot();if(remote.latest.time!==paused)throw Error('paused simulation moved');
 remote.worker.postMessage({type:'pause',value:false});await wait(()=>remote.latest.time>paused+.1);
 remote.worker.postMessage({type:'pause',value:true});await new Promise(r=>setTimeout(r,120));remote.snapshot();const last=remote.latest,position={x:last.actors[0].x,y:last.actors[0].y,time:last.time};
 remote.fail('intentional lifecycle regression');if(remote.remote)throw Error('failed fallback');const restored=remote.snapshot();if(restored.time!==position.time||restored.actors[0].x!==position.x||restored.actors[0].y!==position.y)throw Error('fallback teleported');remote.step(1/60);if(remote.snapshot().time<=position.time)throw Error('fallback did not advance');remote.terminate();
 return {deployed,unit:restored.actors[0].unitId,pause:true,resume:true,fallback:true,closed:remote.closed};
});assert.equal(result.deployed,true);assert.equal(result.unit,'MS_06F');assert.equal(result.closed,true);console.log(result);
}finally{await browser.close();await new Promise(r=>server.close(r));}
