import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { WebSocket } from "ws";
import { restoreState, stateDelta, restoreFlightState } from "../public/state-stream.js";

test("patches reconstruct actor order, removed fields and nested values", () => {
  const old = { actors: [{ id:"a", lock:"b", hp:2 }, { id:"b" }], points:[1] };
  const next = { actors: [{ id:"c" }, { id:"a", hp:1 }], points:[], events:[] };
  assert.deepEqual(restoreState(old, stateDelta(old, next)), next);
  assert.equal(old.actors[0].lock, "b");
});

for(const stream of [1,2])test(`stream ${stream}: 2v2 slow receiver has bounded backlog and catches up with its saved slot`, { timeout:10000 }, async () => {
  const server = spawn(process.execPath, ["server.js"], {cwd:new URL("..", import.meta.url), env:{...process.env,PORT:"0"}});
  const peers = [];
  const send = (ws, message) => ws.send(JSON.stringify(message));
  async function until(check) {
    const deadline = Date.now()+4000;
    while (!check()) { assert.ok(Date.now()<deadline, "timed out"); await sleep(10); }
  }
  try {
    const [log] = await once(server.stdout, "data");
    const port = String(log).match(/:(\d+)/)[1];
    for (let i=0;i<4;i++) {
      const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?stream=${stream}`);
      peers.push(ws);
      Object.assign(ws,{frames:0,bytes:0,fullBytes:0,paused:i===3});
      ws.on("message", raw => {
        const m=JSON.parse(raw);
        if (m.type==="room") ws.room=m;
        if (m.type==="welcome") ws.id=m.id;
        if (m.type==="state_full" || m.type==="state_patch") {
          ws.state=m.state || (stream===2?restoreFlightState:restoreState)(ws.state,m.delta);
          ws.frames++;
          ws.frame=m.frame;
          ws.bytes+=raw.length;
          ws.fullBytes+=Buffer.byteLength(JSON.stringify(ws.state));
          if (!ws.paused) send(ws,{type:"frame_ack",frame:m.frame});
        }
      });
      await once(ws,"open");
      send(ws,{type:"join",room:"sync",create:i===0,loadout:{unit:"RGM_79",kit:"beam_spray",inventory:{RGM_79:2},formation:["RGM_79","RGM_79","RX_77_2","MS_09"],formationKits:["beam_spray","bazooka","kit_4","machine_gun"]}});
      await until(()=>ws.room);
      if(!i){send(ws,{type:"room_rules",rules:{submode:"order",factionRestriction:false}});await until(()=>ws.room.rules?.factionRestriction===false);}
      if(i) send(ws,{type:"ready"});
    }
    const [host,,,slow]=peers;
    await until(()=>host.room.players.filter(p=>p.ready).length>=3);
    send(host,{type:"start"});
    await until(()=>host.frames>=4);
    for(const ws of peers)send(ws,{type:"input",view:{x:1800,y:2200,width:3000,height:1800}});
    await until(()=>host.frames>=12);
    assert.equal(slow.frames,3);
    assert.equal(host.state.actors.filter(a=>a.team===0).length,2);
    const actor=host.state.actors.find(a=>a.id===slow.id);
    assert.deepEqual(actor.deploymentRoster.map(a=>a.kit),["beam_spray","bazooka","kit_4","machine_gun"]);
    send(slow,{type:"deploy",loadout:{unit:"RGM_79",kit:"bazooka",formationSlot:1}});
    slow.paused=false;
    send(slow,{type:"frame_ack",frame:slow.frame});
    await until(()=>slow.state.actors.some(a=>a.id===slow.id&&a.deploymentSlot===1&&a.kit==="bazooka"));
    assert.ok(host.bytes < host.fullBytes*.7);
    console.log(`2v2 selection: ${host.frames} frames, ${host.bytes} wire bytes vs ${host.fullBytes} full-state bytes`);
  } finally {
    for(const ws of peers)ws.terminate();
    server.kill();await once(server,"exit");
  }
});

test("flight patches preserve projectile creation, correction, interception and removal across skipped ticks", async () => {
  const { flightDelta, restoreFlightState } = await import("../public/state-stream.js");
  const base = {id:1, x:100,y:20,angle:0,speed:200,life:2};
  const old = {actors:[], time:1, projectiles:[base, {...base,id:2}, {...base,id:3,target:"pilot"}]};
  const next = {actors:[], time:1.25, projectiles:[
    {...base,x:150,life:1.75},
    {...base,id:3,target:"pilot",angle:.4,x:143,y:24,hp:75,life:1.75},
    {...base,id:4},
  ]};
  const delta = flightDelta(old,next);
  assert.deepEqual(delta.flight.removed,[2]);
  assert.deepEqual(delta.flight.corrected.map(p=>p.id),[3]);
  assert.deepEqual(restoreFlightState(old,JSON.parse(JSON.stringify(delta))),next);
});

test("view patch encoding preserves wire bytes for mixed camera views and skipped send frames", async () => {
  const {createViewPatchEncoder,flightDelta}=await import("../public/state-stream.js");
  const {interestSnapshot}=await import("../public/interest.js");
  const snapshots=Array.from({length:3},(_,i)=>({
    actors:[{id:'pilot',x:i,name:'pilot "}'}],time:i,points:[{id:3,owner:i%2}],
    events:[{id:i,text:'new state'}],projectiles:[10,20].map((id,j)=>({
      id,x:j*20000+i*20,y:0,speed:20,angle:0,life:10-i,owner:'other'
    }))
  }));
  const next=snapshots[2],encode=createViewPatchEncoder(next);
  for(const previous of [snapshots[0],snapshots[1],snapshots[0]]){
    for(const x of [0,20000]){
      const view={x,y:0,width:300,height:200};
      const before=interestSnapshot(previous,view,'pilot'),after=interestSnapshot(next,view,'pilot');
      assert.equal(encode(before,after.projectiles),JSON.stringify(flightDelta(before,after)));
    }
  }
});
