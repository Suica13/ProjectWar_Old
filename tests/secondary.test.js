import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { validateProfile } from "../public/base-ui.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, s) => {
  for (let n = 0; n < Math.ceil(s * 60); n++) w.step(1 / 60);
};
test("Q fires one native 16-shot volley without changing main weapon; held Q never repeats", () => {
  const w = new World(data, false),
    a = w.add("a");
  a.secondarySlot=2; let shots=0;const emit=w.event.bind(w);w.event=(type,e)=>{if(type==='fire'&&e.slot===2)shots++;emit(type,e)};
  w.input("a", { secondary: true });
  step(w, 1.7);
  assert.equal(shots, 16);
  assert.equal(a.ammo[2], 0);
  assert.equal(a.slot, 1);
  assert.equal(a.cooldown, 0);
  step(w, 4);
  assert.equal(shots, 16);
  assert.equal(a.ammo[2], 0);
  w.input("a", {});
  w.input("a", { secondary: true });
  step(w, 1.7);
  assert.equal(shots, 32);
  assert.equal(a.ammo[2], 0);
});
test("Q is independent of main gun, rejects cooldown spam and respects unequipped state", () => {
  const w = new World(data, false),
    a = w.add("a");
  a.secondarySlot=2; let shots=0;const emit=w.event.bind(w);w.event=(type,e)=>{if(type==='fire'&&e.slot===2)shots++;emit(type,e)};
  w.input("a", { secondary: true, fire: true });
  step(w, 0.3);
  assert.ok(a.en < data.unit.stats.en);
  assert.ok(shots > 0);
  w.input("a", {});
  w.input("a", { secondary: true });
  step(w, 2);
  assert.equal(shots, 16);
  assert.equal(a.ammo[2], 0);
  a.secondaryEnabled = false;
  step(w, 3);
  w.input("a", {});
  w.input("a", { secondary: true });
  step(w, 2);
  assert.equal(shots, 16);
  assert.equal(a.ammo[2], 0);
});
test("customization imports owned models and migrates to automatic primary equipment", () => {
  const v = {
    version: 1,
    unit: "RGM_79",
    name: "GM",
    main: 0,
    secondary: false,
  };
  assert.equal(validateProfile(v).main, 1);
  assert.equal(validateProfile(v).secondary, true);
  assert.equal(validateProfile({ ...v, unit: "MS_06F" }).secondary, false);
  assert.equal(
    validateProfile({ ...v, units: ["fake"], facilities: { factory: 99 } })
      .facilities.factory,
    1,
  );
  assert.throws(() => validateProfile({ ...v, unit: "RX_78" }));
  assert.throws(() => validateProfile({ ...v, main: 2 }));
});
