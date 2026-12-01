import test from 'node:test';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {once} from 'node:events';import {WebSocket} from 'ws';
test('empty formations cannot ready or start, valid formations can ready again',{timeout:20000},async()=>{
 const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0',HOST:'127.0.0.1'}}),peers=[];
 const until=async f=>{for(let i=0;i<200;i++){if(f())return;await new Promise(r=>setTimeout(r,20));}throw Error('timeout');};
 try{const [log]=await once(server.stdout,'data'),port=String(log).match(/:(\d+)/)[1];
 const connect=async(create)=>{const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws'),messages=[];peers.push(ws);ws.on('message',d=>messages.push(JSON.parse(d)));await once(ws,'open');const send=m=>ws.send(JSON.stringify(m)),room=()=>messages.filter(m=>m.type==='room').at(-1);send({type:'join',room:'empty-test',create,name:create?'Host':'Guest',loadout:{formation:[null,null,null,null]}});await until(()=>room());return {send,room,messages};};
 const host=await connect(true);host.send({type:'start'});await until(()=>host.messages.some(m=>m.type==='error'));assert.ok(!host.messages.some(m=>m.type==='state'));
 const guest=await connect(false);guest.send({type:'ready'});await until(()=>guest.messages.some(m=>m.type==='error'));assert.ok(guest.room().players.every(p=>!p.ready));
 host.send({type:'room_rules',rules:{submode:'order',factionRestriction:false}});guest.send({type:'loadout',loadout:{unit:'MS_05',inventory:['MS_05'],formation:['MS_05',null,null,null]}});await until(()=>guest.room().players.some(p=>p.loadout.formation[0]==='MS_05'));guest.send({type:'ready'});await until(()=>guest.room().players.some(p=>p.ready));
 }finally{for(const p of peers)p.close();server.kill();await once(server,'exit');}
});
