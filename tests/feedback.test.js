import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { actorLocalPose, visible } from "../public/skeleton.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const advance = (w, t) => {
  for (let s = 0; s < t; s += 1 / 60) w.step(1 / 60);
};
test("empty trigger sounds once per press, including rapid release/repress and reload", () => {
  const w = new World(data, false),
    a = w.add("p");
  w.equip(a, { unit: "RGM_79", kit: "machine_gun" });
  a.en = 0;
  a.ammo[3] = 0;
  w.input("p", { slot: 1, fire: true });
  w.input("p", { slot: 1, fire: true });
  assert.equal(w.events.filter((e) => e.type === "dryFire").length, 1);
  w.input("p", { slot: 1, fire: false });
  w.input("p", { slot: 1, fire: true });
  assert.equal(w.events.filter((e) => e.type === "dryFire").length, 2);
  a.reload = 2;
  w.input("p", { slot: 1 });
  w.input("p", { slot: 1, fire: true });
  assert.equal(w.events.filter((e) => e.type === "dryFire").length, 3);
});
test("single-shot pose holds for two seconds and switching cancels it without imposing cooldown on saber", () => {
  const w = new World(data, false),
    a = w.add("p");
  w.equip(a, { unit: "RGM_79", kit: "bazooka" });
  w.input("p", { slot: 1, fire: true });
  advance(w, 0.42);
  w.input("p", { slot: 1 });
  assert.equal(a.en, data.unit.stats.en);
  const shot = a.lastShot[4];
  const quiet = { ...a, lastShot: a.lastShot.map(() => -10) };
  assert.notDeepEqual(
    actorLocalPose(data, a, shot + 1.9),
    actorLocalPose(data, quiet, shot + 1.9),
  );
  assert.deepEqual(
    actorLocalPose(data, a, shot + 2.13),
    actorLocalPose(data, quiet, shot + 2.13),
  );
  w.input("p", { slot: 0 });
  advance(w, 0.02);
  assert.equal(a.slot, 0);
  assert.equal(a.lastShot[4], -10);
  assert.equal(a.cooldown, 0);
  advance(w, 0.6);
  w.input("p", { slot: 0, fire: true });
  advance(w, 0.02);
  assert.equal(a.attack?.slot, 0);
});
