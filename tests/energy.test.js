import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const advance = (w, t) => {
  for (let i = 0; i < Math.round(t * 60); i++) w.step(1 / 60);
};
test("magazines require EN once per reload, not per shot; insufficient EN cannot reload", () => {
  const w = new World(data, false),
    a = w.add("a");
  w.equip(a, { unit: "RGM_79", kit: "bazooka" });
  a.en = 0;
  a.lastEnergyUse = 100;
  w.input("a", { slot: 1, fire: true });
  advance(w, 0.5);
  w.input("a", { slot: 1 });
  assert.equal(a.ammo[4], 4);
  assert.equal(a.en, 0);
  w.input("a", { slot: 1, reload: true });
  advance(w, 0.1);
  assert.equal(a.reload, 0);
  a.en = 200;
  advance(w, 0.02);
  assert.equal(a.en, 35);
  assert.ok(a.reload > 0);
  advance(w, 0.2);
  assert.equal(a.en, 35);
  w.input("a", { slot: 1 });
  advance(w, 3.6);
  assert.equal(a.ammo[4], 5);
});
test("beam heat locks at full, cannot reset by switching, cools and charges EN on emission", () => {
  const w = new World(data, false),
    a = w.add("a");
  a.en = 750;
  w.input("a", { slot: 1, fire: true });
  advance(w, 0.02);
  assert.equal(a.en, 750);
  advance(w, 0.25);
  w.input("a", { slot: 1 });
  assert.equal(a.en, 750-data.weapons[1].energyCost);
  assert.ok(a.weaponHeat[1] > 0);
  a.weaponHeat[1] = 99;
  a.cooldown = 0;
  w.emit(a, 1);
  assert.equal(a.weaponHeat[1], 100);
  assert.equal(a.weaponHeatLocked[1], true);
  const energy = a.en;
  w.emit(a, 1);
  assert.equal(a.en, energy);
  w.input("a", { slot: 0 });
  advance(w, 0.5);
  assert.equal(a.weaponHeatLocked[1], true);
  advance(w, 5);
  assert.ok(a.weaponHeat[1] > 44 && a.weaponHeat[1] < 46);
  advance(w, 5);
  assert.equal(a.weaponHeat[1], 0);
  assert.equal(a.weaponHeatLocked[1], false);
});
