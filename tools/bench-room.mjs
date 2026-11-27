// Run with node tools/bench-room.mjs. Uses the real server and a full room of WebSocket clients.
import net from "node:net";
import { fork } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import { restoreFlightState } from "../public/state-stream.js";

const server = fork(new URL("../server.js", import.meta.url), [], {
  silent: true, env: { ...process.env, PORT: "0" }
});
const players = Number(process.env.BENCH_PLAYERS || 50);
assert.ok(Number.isInteger(players) && players >= 4 && players <= 50 && players%2 === 0);
const normal = players - Math.ceil(players/6);
const peers = [];
let measuring = false;
const summarize = values => {
  const sorted = [...values].sort((a,b)=>a-b);
  return {count:sorted.length,median:sorted[Math.floor(sorted.length*.5)],p95:sorted[Math.floor(sorted.length*.95)]};
};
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
  // Shared downstream serialization models the VPS uplink. One sixth of peers also
  // have 110 ms propagation in each direction. TCP segment loss is not modeled.
  let linkFree = 0, connections = 0;
  const proxy = net.createServer(client => {
    const delay = connections++ >= normal ? 110 : 0;
    client.setNoDelay(true);
    const upstream = net.connect({port,host:"127.0.0.1",noDelay:true});
    // TCP is ordered. Independent timers can reverse adjacent chunks when
    // their deadlines land in the same millisecond and corrupt a deflate stream.
    const timers = new Set();
    function sender(dest) {
      const queue = [];
      let scheduled = false;
      function flush() {
        while (queue.length && queue[0].at <= performance.now()) {
          const {buf} = queue.shift();
          if (!dest.destroyed) dest.write(buf);
        }
        if (queue.length) {
          const timer = setTimeout(() => { timers.delete(timer); flush(); }, Math.max(1,queue[0].at-performance.now()));
          timers.add(timer);
        } else scheduled = false;
      }
      return (buf,at) => {
        queue.push({buf,at});
        if (!scheduled) { scheduled = true; flush(); }
      };
    }
    const toServer = sender(upstream), toClient = sender(client);
    client.on("data",buf=>toServer(buf,performance.now()+delay));
    upstream.on("data",buf=>{
      const now=performance.now();
      linkFree=Math.max(now,linkFree)+buf.length*8/50000;
      toClient(buf,linkFree+delay);
    });
    const close=()=>{for(const timer of timers)clearTimeout(timer);client.destroy();upstream.destroy();};
    for(const sock of [client,upstream]){sock.on("error",close);sock.on("close",close);}
  });
  await new Promise(r=>proxy.listen(0,"127.0.0.1",r));
  proxy.unref();
  for (let i=0;i<players;i++) {
    const ws = new WebSocket(`ws://127.0.0.1:${proxy.address().port}/ws?stream=2`);
    peers.push(ws);
    ws.frames = 0;
    ws.pings = []; ws.gaps = [];
    ws.on("message", raw => {
      const m = JSON.parse(raw);
      if (m.type === "pong" && ws.pingStart != null) {
        assert.ok(m.sentAt == null || m.sentAt === ws.pingStart);
        ws.pings.push(performance.now()-ws.pingStart);
        ws.pingStart=null;
      }
      if (m.type === "room") ws.room = m;
      if (m.type === "welcome") ws.id = m.id;
      if (m.type !== "state_patch" && m.type !== "state_full") return;
      ws.state = m.state || restoreFlightState(ws.state,m.delta);
      if (measuring) {
        const now=performance.now();
        if (ws.received != null) ws.gaps.push(now-ws.received);
        ws.received=now;
      }
      ws.frames++;
      const ack = () => {
        if (ws.readyState === WebSocket.OPEN) send(ws,{type:"frame_ack",frame:m.frame});
      };
      ack();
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
  await until(()=>host.room.players.filter(p=>p.ready).length===players-1);
  send(host,{type:"start"});
  await until(()=>peers.every(p=>p.frames));
  for (const ws of peers) send(ws,{type:"deploy",loadout:{...ws.loadout,formationSlot:0}});
  await until(()=>host.state?.match.phase==="active",25000);
  assert.equal(host.state.actors.length,players);
  assert.equal(host.state.actors.filter(a=>a.team===0&&a.hp>0).length,players/2);
  assert.equal(host.state.actors.filter(a=>a.team===1&&a.hp>0).length,players/2);
  const start=performance.now(), initialTime=host.state.time, initialFrames=peers.map(p=>p.frames);
  let last=start, bytes=snapBytes(), maxMbps=0, samples=0;
  const initialBytes=bytes;
  measuring = true;
  const fireEvents = new Set();
  while (performance.now()-start < seconds*1000) {
    for (const e of host.state.events) if (e.type === "fire") fireEvents.add(e.id);
    for (const [i,ws] of peers.entries()) {
      if ((samples+i)%15===0 && ws.pingStart == null) {
        ws.pingStart=performance.now();
        send(ws,{type:"ping",sentAt:ws.pingStart});
      }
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
  const stats={scenario:mixed?"mixed":"machine guns",players,seconds:elapsed,fireEvents:fireEvents.size,avgMbps:(snapBytes()-initialBytes)*8/1e6/elapsed,
    peakOneSecondMbps:maxMbps,simulationSecondsPerSecond:(host.state.time-initialTime)/elapsed,
    normalRttMs:summarize(peers.slice(0,normal).flatMap(p=>p.pings)),
    slowRttMs:summarize(peers.slice(normal).flatMap(p=>p.pings)),
    normalGapMs:summarize(peers.slice(0,normal).flatMap(p=>p.gaps)),
    slowGapMs:summarize(peers.slice(normal).flatMap(p=>p.gaps)),
    minimumNormalHz:Math.min(...rates.slice(0,normal)),minimumSlowHz:Math.min(...rates.slice(normal))};
  console.log(JSON.stringify(stats,null,2));
  assert.ok(fireEvents.size >= 30);
  assert.ok(stats.simulationSecondsPerSecond>.95 && stats.minimumNormalHz>=14 && stats.minimumSlowHz>=7);
  assert.ok(stats.peakOneSecondMbps<40,"reserve 10 Mbps for packet overhead and other traffic");
} finally {
  for(const ws of peers)ws.terminate();
  server.kill();await once(server,"exit");
}
