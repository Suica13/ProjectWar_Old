import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { eventEffects } from "../public/effects.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const advance = (w, seconds) => {
  for (let i = 0; i < Math.ceil(seconds * 60); i++) w.step(1 / 60);
};
test("deployment waits ten seconds, validates captured spawn and preserves statistics", () => {
  const w = new World(data, false, data.battleMap),
    a = w.add("pilot");
  w.awaitDeployment(a);
  assert.equal(w.deploy(a.id, { unit: "RX_78_1" }, "point-0"), false);
  assert.equal(w.deploy(a.id, { unit: "RX_78_1" }, "base"), true);
  assert.equal(w.deploy(a.id, { unit: "MS_09" }, "base"), false);
  const p = w.points[0];
  a.x = p.x + 150;
  a.y = p.y;
  advance(w, 8.2);
  assert.equal(p.owner, 0);
  a.hp = 1;
  w.damage(a, null, data.weapons[1], 0);
  assert.equal(a.dead, 10);
  assert.equal(w.deploy(a.id, { unit: "MS_09" }, p.id), false);
  advance(w, 9.9);
  assert.equal(a.hp, 0);
  advance(w, 0.2);
  assert.equal(a.hp, 0);
  assert.equal(w.deploy(a.id, { unit: "MS_09" }, p.id), true);
  assert.equal(a.deaths, 1);
  assert.equal(a.unitId, "MS_09");
  assert.ok(Math.hypot(a.x - p.x, a.y - p.y) < 350);
  assert.equal(w.killFeed.length, 1);
  assert.equal(w.killFeed[0].icon, data.weapons[1].icon);
  w.match.remaining = 0.01;
  advance(w, 0.02);
  assert.equal(w.match.ended, true);
  advance(w, 33.1);
  assert.equal(w.match.returnRemaining, 0);
});
test("contested points stop capture and city geometry is doubled without HQ collision", () => {
  assert.equal(data.battleMap.width, 4800);
  assert.equal(data.battleMap.height, 6000);
  assert.equal(data.battleMap.tileWidth, 40);
  assert.ok(!data.battleMap.obstacles.some((o) => o.label === "HQ"));
  const w = new World(data, false, data.battleMap),
    p = w.points[0];
  const a = w.add("a", false, p.x + 140, p.y),
    b = w.add("b", false, p.x - 140, p.y);
  b.team = 1;
  advance(w, 1.3);
  assert.equal(p.progress, 0);
  assert.equal(p.owner, null);
});
test("prototype Gundam chains authored single-saber stages and emits only the matching swing", () => {
  const d = data.roster.RX_78_1,
    w = new World(data, false),
    a = w.add("a", false, 1600, 1600, "RX_78_1");
  assert.deepEqual(
    d.weapons[0].combos.map((c) => c.clip),
    ["Common_Melee_A_Fast", "Common_Melee_F_Fast"],
  );
  w.input(a.id, { slot: 0, fire: true });
  advance(w, 1.3);
  assert.equal(a.attack.comboIndex, 1);
  assert.equal(a.clip, "Common_Melee_F_Fast");
  assert.deepEqual(
    eventEffects(data, {
      type: "fire",
      unitId: "RX_78_1",
      slot: 0,
      comboIndex: 1,
    }),
    ["Cqb_Fire_1_Pink_L"],
  );
  assert.ok(w.events.some((e) => e.type === "fire" && e.comboIndex === 1));
});
