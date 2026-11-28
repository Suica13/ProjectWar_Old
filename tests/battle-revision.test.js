import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { unitData, UNIT_IDS } from "../public/catalog.js";
import { visible } from "../public/skeleton.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, n) => {
  for (let i = 0; i < n; i++) w.step(1 / 60);
};
test("all imported magazines and reload EN follow weapon contracts", () => {
  for (const id of UNIT_IDS)
    for (const w of unitData(data, id).weapons) {
      if (w.energyMode !== "magazine") continue;
      assert.equal(w.reloadEnergy, w.en * 3, w.id);
      const cap = /Bazooka/i.test(w.id)
        ? 5
        : /90mmMG/i.test(w.id)
          ? 30
          : /120mm|100mm/i.test(w.id)
            ? 25
            : w.category === "missile"
              ? w.fireCycle.length*(w.template==="missile_handheld"?1:3)
              : null;
      if (cap) assert.equal(w.tuning.magazine, cap, w.id);
    }
});
test("Dom chest beam expires in half a second and has five second cooldown", () => {
  const model = unitData(data, "MS_09"),
    weapon = model.weapons[2];
  assert.equal(weapon.tuning.lifetime, 0.5);
  assert.equal(weapon.burst.cooldown, 5);
});
test("EN never passively recovers and battle starts with 5000 strength", () => {
  const w = new World(data, false),
    a = w.add("a");
  a.en = 0;
  step(w, 600);
  assert.equal(a.en, 0);
  assert.deepEqual(w.snapshot().match.gauge, [5000, 5000]);
});
test("units accelerate and coast, Dom walking uses normal inertia and show hover layer", () => {
  const results = [];
  for (const id of ["RGM_79", "MS_09"]) {
    const w = new World(data, false),
      a = w.add("a");
    w.equip(a, { unit: id });
    w.input("a", { x: 1 });
    step(w, 120);
    const v = a.moveVX;
    w.input("a", {});
    step(w, 12);
    assert.ok(a.moveVX > 0 && a.moveVX < v);
    results.push(a.moveVX / v);
    if (id === "MS_09") {
      const model = unitData(data, id),
        layer = model.unit.layers.find((l) => l.name === "Hover");
      assert.equal(visible(layer, a, model), true);
      assert.equal(visible(layer, { ...a, boosting: true }, model), true);
    }
  }
  assert.ok(Math.abs(results[1] - results[0]) < 1e-6);
});
