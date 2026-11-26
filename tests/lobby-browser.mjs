import { identify, startOffline } from "./browser-helpers.mjs";
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { WebSocket } from "ws";
let peer;
import assert from "node:assert/strict";
const child = spawn(process.execPath, ["server.js"], {
  env: { ...process.env, PORT: "0", HOST: "127.0.0.1" },
});
const [out] = await once(child.stdout, "data"),
  port = String(out).match(/:(\d+)/)[1];
const browser = await chromium.launch({
  executablePath:
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  headless: true,
});
const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } }),
  errors = [];
p.on("pageerror", (e) => errors.push(e.message));
try {
  await p.goto("file:///F:/ProjectWar/client.html");
  await p.waitForFunction(
    () =>
      window.ProjectWar?.data && !document.querySelector("#launch").disabled,
  );
  await identify(p);
  await p.screenshot({ path: "tmp/verification/lobby-entry.png" });
  await p.click("#openBattle");
  await p.click("#createOfflineRoom");
  await p.fill("#roomName", "OFFLINE TEST");
  await p.click("#confirmCreateRoom");
  await p.click("#addEnemyAI");
  await p.click("#addEnemyAI");
  assert.equal(await p.locator(".room-player").count(), 3);
  for (let i = 0; i < 14; i++) await p.click("#addAllyAI");
  for (let i = 0; i < 13; i++) await p.click("#addEnemyAI");
  assert.equal(await p.locator(".room-player").count(), 30);
  assert.ok(await p.locator("#addAllyAI").isDisabled());
  assert.ok(await p.locator("#addEnemyAI").isDisabled());
  await p.screenshot({ path: "tmp/verification/room-15v15.png" });
  for (let i = 0; i < 27; i++)
    await p.locator(".room-player button").last().click();
  await p.screenshot({ path: "tmp/verification/offline-room.png" });
  await p.click("#roomSettingsTab");
  await p.screenshot({ path: "tmp/verification/room-settings.png" });
  await p.click("#roomSeatsTab");
  assert.equal(await p.locator("#ready").isVisible(), false);
  await p.click("#sortie");
  await p.waitForFunction(()=>ProjectWar.state?.match.phase==="active",null,{timeout:25000});
  await p.waitForFunction(
    () => ProjectWar.state?.actors.filter((a) => a.bot).length === 2,
  );
  const bots = await p.evaluate(() =>
    ProjectWar.state.actors.filter((a) => a.bot).map((a) => a.unitId),
  );
  assert.ok(bots.every((id) => !["RX_78_1", "MS_14A"].includes(id)));
  await p.click("#menuButton");
  await p.click("#leaveBattle");
  // Probe the local fixture rather than external preset hosts.
  await p.evaluate((port) => {
    for (const preset of ProjectWarPack.config.presetServers)
      preset.address = `127.0.0.1:${port}`;
  }, port);
  await p.click("#openBattle");
  await p.click("#openServers");
  await p.waitForFunction(() =>
    document.querySelector("#preset-primary").textContent.includes("在线"),
  );
  const presetText = await p.locator("#presetServers").innerText();
  assert.doesNotMatch(presetText, /\b\d{1,3}(?:\.\d{1,3}){3}\b/);
  assert.equal(await p.inputValue("#serverAddress"), "");
  await p.screenshot({ path: "tmp/verification/server-list.png" });
  await p.click('.preset-server[data-server="primary"]');
  await p.waitForSelector("#networkLobby:not([hidden])");
  assert.equal(await p.inputValue("#serverAddress"), "");
  assert.doesNotMatch(
    await p.locator("#baseStatus").innerText(),
    /127\.0\.0\.1/,
  );
  assert.doesNotMatch(
    await p.locator("#connectedServer").innerText(),
    /127\.0\.0\.1/,
  );
  await p.click("#createRoom");
  await p.fill("#roomName", "ONLINE TEST");
  await p.click("#confirmCreateRoom");
  await p.waitForSelector("#roomPanel:not([hidden])");
  await p.click("#addEnemyAI");
  await p.waitForFunction(
    () => document.querySelectorAll(".room-player").length === 2,
  );
  peer = new WebSocket(`ws://127.0.0.1:${port}/ws`);
  await once(peer, "open");
  peer.send(
    JSON.stringify({ type: "join", room: "ONLINE TEST", name: "Guest" }),
  );
  await p.waitForFunction(
    () => document.querySelectorAll(".room-player").length === 3,
  );
  assert.ok(await p.locator("#sortie").isDisabled());
  assert.equal(await p.locator("#ready").isVisible(), false);
  await p.screenshot({ path: "tmp/verification/online-room-not-ready.png" });
  peer.send(JSON.stringify({ type: "ready" }));
  await p.waitForFunction(() => !document.querySelector("#sortie").disabled);
  await p.screenshot({ path: "tmp/verification/online-room.png" });
  assert.equal(await p.locator("#ready").isVisible(), false);
  await p.waitForFunction(() => !document.querySelector("#sortie").disabled);
  await p.click("#sortie");
  await p.waitForFunction(()=>ProjectWar.state?.match.phase==="active",null,{timeout:25000});
  await p.waitForFunction(
    () =>
      ProjectWar.state?.actors.find((a) => a.id === ProjectWar.playerId)?.hp >
      0,
  );
  assert.equal(
    await p.evaluate(() => ProjectWar.state.actors.filter((a) => a.bot).length),
    1,
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS offline and online room creation, AI roster, server probes, ready and deployment",
  );
} finally {
  peer?.terminate();
  await browser.close();
  child.kill();
}
