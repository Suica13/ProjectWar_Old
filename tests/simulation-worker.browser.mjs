import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {chromium,firefox} from 'playwright';
const server=http.createServer((req,res)=>{if(req.url==='/'){res.end('<title>Worker regression</title>');return;}const file=path.resolve('public','.'+new URL(req.url,'http://local').pathname);res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'application/json');fs.createReadStream(file).on('error',()=>res.end()).pipe(res);});await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=process.env.TEST_BROWSER==='firefox'?await firefox.launch({headless:true}):await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
const result=await page.evaluate(async()=>{
 const {restoreWorkerState}=await import('/worker-state.js');const {World,TUNING}=await import('/simulation.js'),{muzzlePosition}=await import('/skeleton.js');const data=await(await fetch('/assets/rgm79.json')).json();
 data.roster={RGM_79_G:data.roster.RGM_79_G};const world=new World(data,false);world.aiSeed=123;
 for(let i=0;i<50;i++){const a=world.add('a'+i,i>0,1800+i%10*110,1800+Math.floor(i/10)*110,'RGM_79_G');a.team=i%2;a.hp=1e9;}
 world.muzzle=(a,s)=>muzzlePosition(data,a,s,world.time,TUNING.scale);
 const initial={actors:[...world.actors.values()],match:world.match,points:world.points,time:world.time,serial:world.serial,aiSeed:world.aiSeed,events:[],killFeed:[],projectiles:[]};
 const worker=new Worker('/simulation-worker.js',{type:'module'});let latest,ready,reply;const initialized=new Promise((resolve,reject)=>{ready=resolve;worker.onerror=e=>reject(Error(e.message));worker.onmessage=({data:m})=>{if(m.type==='state')latest=m.delta?restoreWorkerState(latest,m.delta):m.state;if(m.type==='ready')ready();if(m.type==='reply')reply();if(m.type==='failure')reject(Error(m.message));};});
 worker.postMessage({type:'init',data,map:null,initial,manual:true});await initialized;
 const normalize=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x);
 let checks=0;for(let batch=0;batch<12;batch++){
  const input={x:batch%2,y:0,aim:batch*.3,fire:true,slot:1};world.input('a0',input);worker.postMessage({type:'input',id:'a0',value:input});
  const done=new Promise(resolve=>reply=resolve);worker.postMessage({type:'step',count:10});for(let i=0;i<10;i++)world.step(1/60);await done;
  if(normalize(latest)!==normalize(world.snapshot()))return {equal:false,batch};checks++;
 }worker.terminate();return {equal:true,checks,actors:world.actors.size,seconds:world.time};
});assert.equal(result.equal,true,JSON.stringify(result));console.log(JSON.stringify(result));
}finally{await browser.close();await new Promise(r=>server.close(r));}
