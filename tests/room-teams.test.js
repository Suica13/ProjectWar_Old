import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {WebSocket} from 'ws';
test('guests can join teams, full teams reject changes and battle locks team selection',{timeout:15000},async()=>{
 const child=spawn(process.execPath,['server.js'],{cwd:new URL('..',import.meta.url),env:{...process.env,PORT:'0'}}),peers=[];
 try{
 const [out]=await once(child.stdout,'data'),port=String(out).match(/:(\d+)/)[1];
 async function peer(){const ws=new WebSocket(`ws://127.0.0.1:${port}/ws`);ws.messages=[];ws.on('message',b=>ws.messages.push(JSON.parse(b)));peers.push(ws);await once(ws,'open');return ws;}
 async function wait(ws,type,check=()=>true){const end=Date.now()+4000;while(Date.now()<end){const i=ws.messages.findIndex(m=>m.type===type&&check(m));if(i>=0)return ws.messages.splice(i,1)[0];await new Promise(r=>setTimeout(r,10));}throw Error('Timeout '+type);}
 const send=(ws,m)=>ws.send(JSON.stringify(m)),a=await peer(),b=await peer(),aid=(await wait(a,'welcome')).id,bid=(await wait(b,'welcome')).id;
 send(a,{type:'join',room:'maps',create:true,name:'Host'});await wait(a,'room');send(b,{type:'join',room:'maps',name:'Guest'});await wait(b,'room');
 send(a,{type:'room_rules',rules:{submode:'CE0071',factionRestriction:true}});const locked=await wait(a,'error');assert.match(locked.message,/\u5c1a\u672a\u5f00\u653e/);
 send(a,{type:'room_rules',rules:{submode:'UC0079',factionRestriction:true}});await wait(a,'room',r=>r.rules?.submode==='UC0079');
 send(b,{type:'join_team',team:0});await wait(a,'room',r=>r.players.find(p=>p.id===bid)?.team===0);
 send(b,{type:'join_team',team:1});await wait(a,'room',r=>r.players.find(p=>p.id===bid)?.team===1);
 send(b,{type:'fill_bots',team:0});send(b,{type:'ping'});await wait(b,'pong');assert.ok(!a.messages.some(m=>m.type==='room'&&m.players.length>2));
 for(const team of [0,1,0,1])send(a,{type:'fill_bots',team});
 const full=await wait(b,'room',r=>r.players.length===50);assert.equal(full.players.filter(p=>p.team===0).length,25);assert.ok(full.players.filter(p=>p.bot).every(p=>/^AI-Normal\[[A-Z][0-9]{2}\]$/.test(p.name)));
 send(b,{type:'join_team',team:0});send(b,{type:'ready'});
 const ready=await wait(a,'room',r=>r.players.find(p=>p.id===bid)?.ready);assert.equal(ready.players.find(p=>p.id===bid).team,1);
 send(a,{type:'room_rules',rules:{submode:'order',factionRestriction:false}});await wait(a,'room',r=>r.rules?.factionRestriction===false);send(b,{type:'ready'});await wait(a,'room',r=>r.players.find(p=>p.id===bid)?.ready);
 send(a,{type:'start'});await wait(a,'started');
 send(a,{type:'deploy',loadout:{unit:'RGM_79',kit:'beam_spray'}});send(b,{type:'deploy',loadout:{unit:'RGM_79',kit:'beam_spray'}});
 await wait(a,'deployment',m=>m.ok);await wait(b,'deployment',m=>m.ok);
 const state=await wait(a,'state',m=>m.actors.find(p=>p.id===bid)?.awaitingSortie===false);
 assert.equal(state.actors.length,50);assert.equal(state.actors.find(p=>p.id===aid).team,0);assert.equal(state.actors.find(p=>p.id===bid).team,1);
 send(b,{type:'join_team',team:0});const next=await wait(b,'state',m=>m.time>state.time);assert.equal(next.actors.find(p=>p.id===bid).team,1);
 }finally{for(const p of peers)p.terminate();child.kill();await once(child,'exit');}
});
