import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { visible } from "../public/skeleton.js";
import { unitData, UNIT_IDS } from "../public/catalog.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, n) => {
  for (let i = 0; i < n; i++) w.step(1 / 60);
};
test("beam spray and rifles generate thirty percent heat on emission", () => {
  for (const id of UNIT_IDS) {
    const model = unitData(data, id);
    for (const weapon of model.weapons)
      if (/BeamSpray|BeamRifle/i.test(weapon.id))
        assert.equal(weapon.heat.perShot, 30);
  }
  const w = new World(data, false),
    a = w.add("a");
  w.emit(a, 1);
  assert.equal(a.weaponHeat[1], 30);
});
test("tackle locks steering and movement through the action but adds forward lunge", () => {
  const w = new World(data, false),
    a = w.add("a");
  a.angle = 0;
  a.elevation = 0;
  const x = a.x,
    y = a.y;
  w.input(a.id, { skill: true, aim: 0 });
  step(w, 1);
  assert.ok(a.attack?.skill);
  w.input(a.id, { x: -1, y: 1, aim: Math.PI });
  step(w, 40);
  assert.ok(Math.abs(a.x - x - 70) < 0.01);
  assert.equal(a.y, y);
  assert.equal(a.angle, 0);
  step(w, 45);
  assert.ok(a.y > y);
});
test("landing event occurs once after air drop and once after boost settles", () => {
  const w = new World(data, false),
    a = w.add("a");
  const seen = new Set();
  const tick = (n) => {
    for (let i = 0; i < n; i++) {
      w.step(1 / 60);
      for (const e of w.events) if (e.type === "landing") seen.add(e.id);
    }
  };
  tick(60);
  assert.equal(a.elevation, 0);
  assert.equal(seen.size, 1);
  w.input(a.id, { x: 1, boost: true });
  tick(30);
  assert.equal(a.elevation, 8);
  w.input(a.id, {});
  tick(60);
  assert.equal(a.elevation, 0);
  assert.equal(seen.size, 2);
});
test("Zaku uses authored attack axe layer and restores idle axe afterwards", () => {
  const model = unitData(data, "MS_06F"),
    w = new World(data, false),
    a = w.add("a");
  w.equip(a, { unit: "MS_06F" });
  a.slot = 0;
  const idle = model.unit.layers.find((l) => l.name === "ZN_HeatHawk_A"),
    attack = model.unit.layers.find((l) => l.name === "ZN_HeatHawk_A_Step2");
  assert.equal(visible(idle, a, model), true);
  a.attack = { slot: 0 };
  assert.equal(visible(idle, a, model), false);
  assert.equal(visible(attack, a, model), true);
  a.attack = null;
  assert.equal(visible(attack, a, model), false);
});
