import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import assert from 'node:assert/strict';
import {identify} from './browser-helpers.mjs';
const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0'}});
let browser,peer,timer;
try{
 const [out]=await once(child.stdout,'data'),port=String(out).match(/:(\d+)/)[1];
 browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{
  const Native=WebSocket;
  window.WebSocket=class extends Native {
   constructor(...args){super(...args);window.testSocket=this;const replay=new WeakSet();let at=0,n=0;
    this.addEventListener('message',e=>{if(replay.has(e))return;e.stopImmediatePropagation();const copy=new MessageEvent('message',{data:e.data});replay.add(copy);at=Math.max(at+1,performance.now()+60+[0,15,30,5][n++%4]);setTimeout(()=>this.dispatchEvent(copy),Math.max(0,at-performance.now()));});
   }
   send(value){setTimeout(()=>{if(this.readyState===1)super.send(value)},70)}
  };
 });
 await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 await page.evaluate(async()=>{const {LocalMotion,SnapshotTimeline}=await import('projectwar/network-motion.js');const render=LocalMotion.prototype.render,sample=SnapshotTimeline.prototype.sample;
  LocalMotion.prototype.render=function(...args){const a=render.apply(this,args);window.localPilot=this;if(args[0].entryActive&&a.elevation>1&&a.elevation<449)(window.entryHeights??=[]).push(a.elevation);window.predicted={x:a.x,y:a.y};return a};
  window.motionSamples=[];SnapshotTimeline.prototype.sample=function(now){const r=sample.call(this,now);if(r&&window.collectMotion)window.motionSamples.push({now,time:r.time,actors:r.actors.map(a=>({id:a.id,x:a.x,y:a.y}))});return r};
 });
 await page.evaluate(port=>{document.getElementById('serverAddress').value='ws://127.0.0.1:'+port+'/ws';document.getElementById('launch').click()},port);
 await page.waitForFunction(()=>window.ProjectWar.playerId);
 await page.evaluate(()=>testSocket.send(JSON.stringify({type:'join',room:'latency',create:true,name:'A',loadout:{unit:'RGM_79',kit:'machine_gun'}})));
 await page.waitForTimeout(250);
 peer=new WebSocket('ws://127.0.0.1:'+port+'/ws');let peerId;const messages=[];
 peer.on('message',raw=>{const m=JSON.parse(raw);messages.push(m);if(m.type==='welcome')peerId=m.id});await once(peer,'open');
 peer.send(JSON.stringify({type:'join',room:'latency',name:'B',loadout:{unit:'MS_09',kit:'bazooka'}}));
 await page.waitForTimeout(200);peer.send(JSON.stringify({type:'ready'}));
 await page.evaluate(()=>{for(const team of [0,1])for(let i=0;i<4;i++)testSocket.send(JSON.stringify({type:'add_bot',team}));});
 await page.waitForTimeout(250);peer.send(JSON.stringify({type:'ready'}));
 await page.evaluate(()=>testSocket.send(JSON.stringify({type:'start'})));
 await page.waitForFunction(()=>ProjectWar.state?.actors.length===10);
 peer.send(JSON.stringify({type:'deploy',spawnId:'base',loadout:{unit:'MS_09',kit:'bazooka'}}));
 await page.waitForFunction(()=>ProjectWar.state?.match.phase==='active'&&!ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId)?.entryActive,null,{timeout:30000});
 assert.ok(await page.evaluate(()=>new Set(entryHeights).size>60),'entry renders more than 20 Hz snapshots');
 await page.keyboard.down('KeyW');
 await page.waitForFunction(()=>{const a=ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId);return predicted.y<a.y-1},{},{timeout:3000});
 await page.keyboard.up('KeyW');
 await page.waitForFunction(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId)?.clientControlled);
 await page.mouse.move(940,330);await page.mouse.down();
 await page.waitForFunction(()=>{const a=ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId),own=localPilot.world.actors.get(a.id);return own.ammo[own.slot]<a.ammo[own.slot]},null,{timeout:3000});
 await page.waitForFunction(()=>ProjectWar.state.projectiles.some(p=>p.owner===ProjectWar.playerId&&p.clientShotId));
 await page.mouse.up();
 timer=setInterval(()=>peer.send(JSON.stringify({type:'input',x:0,y:-1,aim:-Math.PI/2,slot:1,boost:true})),1000/60);
 await page.waitForTimeout(400);await page.evaluate(()=>{window.collectMotion=true;window.motionSamples=[]});
 await page.waitForTimeout(1800);clearInterval(timer);timer=null;
 const samples=await page.evaluate(()=>motionSamples);
 const positions=samples.map(s=>({...s,actor:s.actors.find(a=>a.id===peerId)})).filter(s=>s.actor);
 let backwards=0,maxFrame=0;
 for(let i=1;i<positions.length;i++){if(positions[i].actor.y>positions[i-1].actor.y+.01)backwards++;maxFrame=Math.max(maxFrame,positions[i].now-positions[i-1].now)}
 assert.equal(backwards,0);assert.ok(positions.length>30);assert.ok(positions.at(-1).actor.y<positions[0].actor.y-100);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({result:'PASS real two-client, ten-unit WebSocket with 130-160 ms artificial round trip; prediction precedes acknowledgement; boosted remote never reverses',frames:positions.length,maxFrameMs:Math.round(maxFrame)}));
}finally{if(timer)clearInterval(timer);peer?.close();await browser?.close();child.kill()}
