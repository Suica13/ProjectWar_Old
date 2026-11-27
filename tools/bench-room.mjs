// Run with node tools/bench-room.mjs. Uses the real server and thirty WebSocket clients.
import { fork } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { restoreFlightState } from "../public/state-stream.js";

const server = fork(new URL("../server.js", import.meta.url), [], {
  silent: true, env: { ...process.env, PORT: "0" }
});
const peers = [];
const mixed = process.argv.includes("--mixed");
const seconds = Number(process.env.BENCH_SECONDS || 30);
assert.ok(Number.isFinite(seconds) && seconds >= 10 && seconds <= 600);
const kits = [["MS_06F","machine_gun"],["RX_77_2","kit_4"],["RGM_79_G","missile_launcher"],["MS_09","bazooka"]];
const send = (ws, message) => ws.send(JSON.stringify(message));
async function until(check, timeout = 6000) {
  const end = performance.now() + timeout;
  while (!check()) {
    assert.ok(performance.now() < end, "room timed out");
    await sleep(10);
  }
}
const snapBytes = () => peers.reduce((total,p) => total + p._socket.bytesRead,0);
try {
  const [line] = await once(server.stdout,"data");
  const port = String(line).match(/:(\d+)/)[1];
  for (let i=0;i<30;i++) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws?stream=2`);
    peers.push(ws);
    ws.frames = 0;
    ws.on("message", raw => {
      const m = JSON.parse(raw);
      if (m.type === "room") ws.room = m;
      if (m.type === "welcome") ws.id = m.id;
      if (m.type !== "state_patch" && m.type !== "state_full") return;
      ws.state = m.state || restoreFlightState(ws.state,m.delta);
      ws.frames++;
      const ack = () => {
        if (ws.readyState === WebSocket.OPEN) send(ws,{type:"frame_ack",frame:m.frame});
      };
      if (i >= 25) setTimeout(ack,220);
      else ack();
    });
    await once(ws,"open");
    const [unit,kit] = kits[mixed ? i % kits.length : 0];
    ws.loadout = {unit,kit,formation:[unit]};
    send(ws,{type:"join",room:"capacity",create:i===0,name:"Pilot "+i,
      loadout:ws.loadout});
    await until(()=>ws.room);
    if (i) send(ws,{type:"ready"});
  }
  const host = peers[0];
  await until(()=>host.room.players.filter(p=>p.ready).length===29);
  send(host,{type:"start"});
  await until(()=>peers.every(p=>p.frames));
  for (const ws of peers) send(ws,{type:"deploy",loadout:{...ws.loadout,formationSlot:0}});
  await until(()=>host.state?.match.phase==="active",25000);
  assert.equal(host.state.actors.length,30);
  assert.equal(host.state.actors.filter(a=>a.team===0&&a.hp>0).length,15);
  assert.equal(host.state.actors.filter(a=>a.team===1&&a.hp>0).length,15);
  const start=performance.now(), initialTime=host.state.time, initialFrames=peers.map(p=>p.frames);
  let last=start, bytes=snapBytes(), maxMbps=0, samples=0;
  const initialBytes=bytes;
  const fireEvents = new Set();
  while (performance.now()-start < seconds*1000) {
    for (const e of host.state.events) if (e.type === "fire") fireEvents.add(e.id);
    for (const [i,ws] of peers.entries()) {
      const actor = ws.state.actors.find(a=>a.id===ws.id);
      const dir = actor.team ? -1 : 1;
      const target = mixed && ws.state.actors.find(a=>a.team!==actor.team && a.hp>0);
      if (actor.hp <= 0 && actor.dead <= 0 && samples%30===0)
        send(ws,{type:"deploy",loadout:{...ws.loadout,formationSlot:0}});
      send(ws,{type:"input",seq:samples+1,x:Math.sin(samples*.03+i),y:dir,
        slot:actor.primarySlot,lock:target?.id || null,secondary:mixed && samples%12<3,fire:true,boost:samples%120<50,aim:dir*Math.PI/2+.25*Math.sin(samples*.1+i)});
    }
    samples++;
    await sleep(33);
    const now=performance.now();
    if (now-last>=1000) {
      const current=snapBytes();
      maxMbps=Math.max(maxMbps,(current-bytes)*.008/(now-last));
      last=now;bytes=current;
    }
  }
  const elapsed=(performance.now()-start)/1000;
  const rates=peers.map((p,i)=>(p.frames-initialFrames[i])/elapsed);
  const stats={scenario:mixed?"mixed":"machine guns",players:30,seconds:elapsed,fireEvents:fireEvents.size,avgMbps:(snapBytes()-initialBytes)*8/1e6/elapsed,
    peakOneSecondMbps:maxMbps,simulationSecondsPerSecond:(host.state.time-initialTime)/elapsed,
    minimumNormalHz:Math.min(...rates.slice(0,25)),minimumSlowHz:Math.min(...rates.slice(25))};
  console.log(JSON.stringify(stats,null,2));
  assert.ok(fireEvents.size >= 30);
  assert.ok(stats.simulationSecondsPerSecond>.95 && stats.minimumNormalHz>=14 && stats.minimumSlowHz>=7);
  assert.ok(stats.peakOneSecondMbps<40,"reserve 10 Mbps for packet overhead and other traffic");
} finally {
  for(const ws of peers)ws.terminate();
  server.kill();await once(server,"exit");
}
