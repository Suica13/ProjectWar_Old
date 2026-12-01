import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { WebSocket } from "ws";
test(
  "two real WebSocket clients share authoritative state and reconnect retention and explicit leave cleanup",
  { timeout: 45000 },
  async () => {
    const child = spawn(process.execPath, ["server.js"], {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, PORT: "0" },
    });
    const waitFor=async(predicate)=>{const deadline=Date.now()+10000;while(!predicate()){if(Date.now()>deadline)throw Error("Timed out waiting for server state");await new Promise(r=>setTimeout(r,20));}};
    let a, b, c;
    try {
      const [out] = await once(child.stdout, "data");
      const port = String(out).match(/:(\d+)/)[1];
      const status = await (await fetch(`http://127.0.0.1:${port}/`)).json();
      assert.equal(status.service, "ProjectWar Server");
      async function client(token = "") {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws${token ? "?resume="+token : ""}`);
        ws.states = [];
        ws.on("message", (raw) => {
          const m = JSON.parse(raw);
          if (m.type === "welcome") {ws.id = m.id;ws.token = m.token;}
          else if (m.type === "state") ws.states.push(m);
          else (ws.messages ||= []).push(m);
        });
        await once(ws, "open");await waitFor(()=>ws.id);
        return ws;
      }
      a = await client();
      b = await client();
      await new Promise((r) => setTimeout(r, 100));
      assert.equal(a.states.length, 0);
      a.send(
        JSON.stringify({
          type: "join",
          room: "test",
          name: "A",
          loadout: { unit: "MS_06F", kit: "machine_gun", main: 1 },
        }),
      );
      b.send(
        JSON.stringify({
          type: "join",
          room: "test",
          name: "B",
          loadout: { unit: "MS_09", kit: "bazooka", main: 1 },
        }),
      );
      await waitFor(()=>a.messages?.filter(m=>m.type==="room").at(-1)?.players.length===2);
      a.send(JSON.stringify({type:"room_rules",rules:{submode:"order",factionRestriction:false}}));
      await waitFor(()=>a.messages?.filter(m=>m.type==="room").at(-1)?.rules?.factionRestriction===false);
      b.send(JSON.stringify({ type: "add_bot", team: 0 }));
      await new Promise((r) => setTimeout(r, 40));
      assert.equal(
        a.messages.filter((m) => m.type === "room").at(-1).players.length,
        2,
      );
      for (let i = 0; i < 25; i++)
        for (const team of [0, 1])
          a.send(JSON.stringify({ type: "add_bot", team }));
      for(let attempt=0;attempt<100&&a.messages.filter(m=>m.type==="room").at(-1)?.players.length!==50;attempt++)await new Promise(r=>setTimeout(r,20));
      const full = a.messages.filter((m) => m.type === "room").at(-1);
      assert.equal(full.players.length, 50);
      for (const team of [0, 1])
        assert.equal(full.players.filter((p) => p.team === team).length, 25);
      c = await client();
      c.send(JSON.stringify({ type: "join", room: "test" }));
      a.send(JSON.stringify({ type: "start" }));
      await new Promise((r) => setTimeout(r, 50));
      assert.ok(c.messages.some((m) => m.type === "error"));
      assert.equal(a.states.length, 0);
      await new Promise(r => setTimeout(r, 1000));
      for (const bot of full.players.filter((p) => p.bot))
        a.send(JSON.stringify({ type: "remove_bot", id: bot.id }));
      await waitFor(()=>a.messages?.filter(m=>m.type==="room").at(-1)?.players.length===2);
      assert.equal(
        a.messages
          .filter((m) => m.type === "room")
          .at(-1)
          .players.find((p) => p.id === a.id).ready,
        false,
      );
      b.send(JSON.stringify({ type: "ready" }));
      await waitFor(()=>a.messages.filter(m=>m.type==="room").at(-1)?.players.find(p=>p.id===b.id)?.ready);
      a.send(JSON.stringify({ type: "start" }));
      await waitFor(()=>b.states.length>0);
      assert.ok(b.states.at(-1).actors.every((p) => p.hp === 0));
      a.send(
        JSON.stringify({
          type: "deploy",
          spawnId: "base",
          loadout: { unit: "MS_06F", kit: "machine_gun" },
        }),
      );
      b.send(
        JSON.stringify({
          type: "deploy",
          spawnId: "base",
          loadout: { unit: "MS_09", kit: "bazooka" },
        }),
      );
      a.send(JSON.stringify({ type: "chat", text: "hello" }));
      await waitFor(()=>b.states.at(-1)?.actors.filter(p=>p.hp>0).length===2&&b.messages?.some(m=>m.type==="chat"&&m.text==="hello"));
      assert.ok(
        b.messages.some((m) => m.type === "chat" && m.text === "hello"),
      );
      assert.notEqual(a.id, b.id);
      const opening = b.states.at(-1).actors;
      assert.ok(opening.find((p) => p.id === a.id).hp>0);
      assert.notEqual(opening.find(p=>p.id===a.id).team,opening.find(p=>p.id===b.id).team);
      assert.ok(a.states.at(-1).actors.some((p) => p.id === b.id));
      a.send(
        JSON.stringify({
          type: "input",
          y: -1,
          aim: -Math.PI / 2,
          slot: 4,
          hp: 999999,
        }),
      );
      await waitFor(()=>b.states.at(-1)?.actors.find(p=>p.id===a.id)?.slot===4);
      const observed = b.states.at(-1).actors.find((p) => p.id === a.id);
      assert.ok(Number.isFinite(observed.x)&&Number.isFinite(observed.y));
      assert.equal(observed.hp, opening.find(p=>p.id===a.id).hp);
      assert.equal(observed.slot, 4);
      assert.equal(observed.kit, "machine_gun");
      assert.equal(a.states.at(-1).actors.find((p) => p.id === b.id).slot, 1);
      assert.equal(observed.unitId, "MS_06F");
      assert.equal(
        a.states.at(-1).actors.find((p) => p.id === b.id).unitId,
        "MS_09",
      );
      assert.equal(observed.input, undefined);
      const id = a.id, token = a.token;
      a.close();
      await once(a, "close");
      await waitFor(()=>b.messages.filter(m=>m.type==='room').at(-1)?.players.find(p=>p.id===id)?.disconnected);
      assert.ok(b.states.at(-1).actors.some((p) => p.id === id));
      assert.ok(b.messages.filter(m=>m.type==='room').at(-1).players.find(p=>p.id===id).disconnected);
      a = await client(token);
      await waitFor(()=>a.states.at(-1)?.actors.some(p=>p.id===id));
      assert.equal(a.id,id);
      assert.ok(a.states.at(-1).actors.some(p=>p.id===id));
      a.send(JSON.stringify({type:'leave'}));
      await waitFor(()=>!b.states.at(-1)?.actors.some(p=>p.id===id));
      assert.ok(!b.states.at(-1).actors.some(p=>p.id===id));
      const res = await fetch(`http://127.0.0.1:${port}/`);
      assert.equal(res.status, 200);
      assert.match(await res.text(), /ProjectWar/);
    } finally {
      c?.terminate();
      a?.terminate();
      b?.terminate();
      child.kill();
      await once(child, "exit");
    }
  },
);
