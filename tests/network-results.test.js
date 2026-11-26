import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { WebSocket } from "ws";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test(
  "only host can return every participant to room after the cutin and two-second blackout",
  { timeout: 12000 },
  async () => {
    const script = `import {World} from './public/simulation.js';World.prototype.beginIntro=function(){};const original=World.prototype.step;World.prototype.step=function(dt){if(!this.match.ended)this.match.remaining=Math.min(this.match.remaining,.3);return original.call(this,dt);};await import('./server.js');`;
    const child = spawn(
      process.execPath,
      ["--input-type=module", "-e", script],
      {
        cwd: new URL("..", import.meta.url),
        env: { ...process.env, PORT: "0", HOST: "127.0.0.1" },
      },
    );
    const clients = [];
    try {
      const [out] = await once(child.stdout, "data"),
        port = String(out).match(/:(\d+)/)[1];
      for (let i = 0; i < 2; i++) {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
        ws.messages = [];
        ws.on("message", (r) => ws.messages.push(JSON.parse(r)));
        await once(ws, "open");
        clients.push(ws);
      }
      const [host, guest] = clients,
        send = (w, m) => w.send(JSON.stringify(m));
      send(host, { type: "join", room: "results" });
      await wait(40);
      send(guest, { type: "join", room: "results" });
      await wait(40);
      send(guest, { type: "ready" });
      await wait(40);
      send(host, { type: "start" });
      await wait(500);
      assert.ok(host.messages.some((m) => m.type === "state" && m.match.ended));
      send(host, { type: "return_lobby" });
      send(guest, { type: "return_lobby" });
      await wait(100);
      assert.ok(
        clients.every((c) => !c.messages.some((m) => m.type === "returned")),
      );
      await wait(4900);
      send(guest, { type: "return_lobby" });
      await wait(80);
      assert.ok(
        clients.every((c) => !c.messages.some((m) => m.type === "returned")),
      );
      send(host, { type: "return_lobby" });
      await wait(100);
      for (const c of clients) {
        assert.equal(
          c.messages.find((m) => m.type === "returned")?.destination,
          "room",
        );
        const room = c.messages.filter((m) => m.type === "room").at(-1);
        assert.equal(room.playing, false);
        assert.equal(room.players.length, 2);
      }
    } finally {
      for (const c of clients) c.terminate();
      child.kill();
      await once(child, "exit");
    }
  },
);
