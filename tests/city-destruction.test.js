import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { circleHitsMap, mapRayHit } from "../public/battle-map.js";
import { randomBot, aiUnitCandidates, botInput } from "../public/ai.js";
import { serverEndpoint } from "../public/assets.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, n) => {
  for (let i = 0; i < n; i++) w.step(1 / 60);
};
test("close combat at enemy HQ never clamps either unit to the old world boundary", () => {
  const w = new World(data, false, data.battleMap),
    a = w.add("a", false, 3640, 5300),
    b = w.add("b", false, 3680, 5300);
  b.team = 1;
  a.angle = 0;
  a.slot = a.input.slot = 0;
  w.input(a.id, { slot: 0, aim: 0, fire: true });
  for (let i = 0; i < 50; i++) {
    const before = [a.x, a.y, b.x, b.y];
    w.step(1 / 60);
    assert.ok(Math.hypot(a.x - before[0], a.y - before[1]) < 40);
    assert.ok(Math.hypot(b.x - before[2], b.y - before[3]) < 40);
    assert.ok(a.y > 5000 && b.y > 5000);
  }
});
test("points are passable and enlarged; abandoned neutral progress decays, owned control recovers", () => {
  const w = new World(data, false, data.battleMap),
    p = w.points[0];
  assert.equal(p.radius, 280);
  assert.equal(circleHitsMap(w.map, p.x, p.y, 32), false);
  p.progress = 0.6;
  p.capturing = 0;
  step(w, 60);
  assert.ok(p.progress < 0.6 && p.progress > 0.5);
  p.owner = 0;
  p.progress = 0.6;
  step(w, 60);
  assert.ok(p.progress > 0.6 && p.progress < 0.7);
  const a = w.add("a", false, p.x, p.y);
  a.team = 1;
  step(w, 400);
  assert.equal(p.owner, null);
  step(w, 500);
  assert.equal(p.owner, 1);
  assert.equal(p.progress, 1);
});
const arena = () => ({
  width: 3200,
  height: 3200,
  spawns: [
    { x: 500, y: 500 },
    { x: 2500, y: 2500 },
  ],
  obstacles: [
    {
      id: "house",
      label: "House",
      x: 1600,
      y: 1600,
      width: 100,
      height: 300,
      angle: 0,
      hp: 20000,
      maxHp: 20000,
    },
  ],
});
test("projectile and melee damage destroy buildings, remove collision, replicate HP and isolate matches", () => {
  const source = arena(),
    w = new World(data, false, source),
    a = w.add("a", false, 1400, 1600),
    house = w.map.obstacles[0];
  a.angle = 0;
  w.emit(a, 1);
  step(w, 20);
  assert.ok(house.hp < 20000 && house.hp > 0);
  assert.equal(source.obstacles[0].hp, 20000);
  a.x = 1500;
  a.slot = a.input.slot = 0;
  w.input(a.id, { slot: 0, aim: 0, fire: true });
  step(w, 30);
  assert.ok(house.hp < 15000);
  const before = house.hp;
  step(w, 5);
  assert.equal(house.hp, before);
  for (let i = 0; i < 10 && house.hp; i++) w.emit(a, 1);
  step(w, 20);
  assert.equal(house.hp, 0);
  assert.equal(mapRayHit(w.map, 1400, 1600, 1800, 1600), Infinity);
  assert.equal(circleHitsMap(w.map, 1600, 1600, 32), false);
  assert.equal(w.snapshot().buildings[0].hp, 0);
  assert.ok(w.events.some((e) => e.type === "buildingDestroyed"));
});
test("AI roster excludes WIP and live AI approaches, fires and reloads", () => {
  for (let i = 0; i < 100; i++)
    assert.ok(aiUnitCandidates(data).includes(randomBot(data, i).loadout.unit));
  const w = new World(data, false),
    a = w.add("bot", true, 1000, 1600, "MS_06F"),
    target = w.add("target", false, 2100, 1600);
  target.hp = 999999;
  w.equip(a, { unit: "MS_06F", kit: "machine_gun" });
  w.aiSeed=0;botInput(w,a,data.roster.MS_06F);a.aiStyle.personality="ranged";
  const x = a.x;
  let travelled=0;for(let i=0;i<150;i++){const before={x:a.x,y:a.y};step(w,1);travelled+=Math.hypot(a.x-before.x,a.y-before.y);}
  assert.ok(travelled > 50);
  assert.ok(a.lastShot[1] > 0);
  a.ammo[1] = 0;
  step(w, 1);
  assert.ok(a.reload > 0);
});
test("weapon changes and Greed-style endpoint config use 13450", () => {
  for (const model of [data, ...Object.values(data.roster)])
    for (const w of model.weapons)
      if (w.category === "machine_gun") assert.equal(w.tuning.interval, 0.13);
  assert.equal(data.roster.MS_09.weapons[2].heat.perShot, 80);
  assert.equal(serverEndpoint("127.0.0.1"), "ws://127.0.0.1:13450/ws");
  assert.equal(
    serverEndpoint("192.168.1.10:13450"),
    "ws://192.168.1.10:13450/ws",
  );
  assert.throws(() => serverEndpoint("file:///x"));
  const cfg = JSON.parse(
    fs.readFileSync(new URL("../public/config.json", import.meta.url)),
  );
  assert.ok(cfg.presetServers.every((p) => p.address.endsWith(":13450")));
});
