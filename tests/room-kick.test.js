import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {WebSocket} from 'ws';
test('only the room host can kick another player; kicked players retain lobby connection',{timeout:10000},async()=>{
 const server=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0'}}),peers=[];
 try{
  const [out]=await once(server.stdout,'data'),port=String(out).match(/:(\d+)/)[1];
  async function peer(){const ws=new WebSocket(`ws://127.0.0.1:${port}/ws`);peers.push(ws);ws.messages=[];ws.on('message',raw=>ws.messages.push(JSON.parse(raw)));await once(ws,'open');return ws;}
  async function wait(ws,type,predicate=()=>true){const until=Date.now()+3000;while(Date.now()<until){const i=ws.messages.findIndex(m=>m.type===type&&predicate(m));if(i>=0)return ws.messages.splice(i,1)[0];await new Promise(r=>setTimeout(r,10));}throw Error(type+' timeout');}
  const send=(ws,msg)=>ws.send(JSON.stringify(msg)),host=await peer(),guest=await peer();
  const hid=(await wait(host,'welcome')).id,gid=(await wait(guest,'welcome')).id;
  send(host,{type:'join',room:'kick',create:true});await wait(host,'room');send(guest,{type:'join',room:'kick'});await wait(host,'room',m=>m.players.length===2);
  send(guest,{type:'kick_player',id:hid});send(host,{type:'kick_player',id:hid});send(guest,{type:'ping'});await wait(guest,'pong');assert.ok(!host.messages.some(m=>m.type==='kicked'));
  send(host,{type:'kick_player',id:gid});await wait(guest,'kicked');const room=await wait(host,'room',m=>m.players.length===1);assert.equal(room.players[0].id,hid);
  send(guest,{type:'ping'});await wait(guest,'pong');send(guest,{type:'join',room:'other',create:true});assert.equal((await wait(guest,'room',m=>m.name==='other')).host,gid);
 }finally{for(const ws of peers)ws.terminate();server.kill();await once(server,'exit');}
});
