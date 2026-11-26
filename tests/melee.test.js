import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { actorLocalPose } from "../public/skeleton.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, t) => {
  for (let n = 0; n < Math.ceil(t * 60); n++) w.step(1 / 60);
};
test("AF melee lunges at 1.25x, chains once and releases switching after recovery", () => {
  const w = new World(data, false),
    a = w.add("a");
  a.slot = 0;
  w.input("a", { slot: 0, fire: true });
  w.step(1 / 60);
  w.input("a", { slot: 0 });
  const y = a.y;
  step(w, 0.55);
  assert.ok(y - a.y > 45);
  assert.ok(y - a.y < 60);
  step(w, 0.55);
  w.input("a", { slot: 0, fire: true });
  w.input("a", { slot: 0 });
  step(w, 0.55);
  assert.equal(a.attack.comboIndex, 1);
  step(w, 1.2);
  assert.equal(a.attack, null);
  assert.equal(a.meleeBuffered, false);
  assert.equal(a.comboIndex, 1);
  w.input("a", { slot: 1 });
  step(w, 0.6);
  assert.equal(a.slot, 1);
  assert.equal(a.attack, null);
});
test("melee active window catches entering targets, then closes; every rendered curve is finite", () => {
  const w = new World(data, false),
    a = w.add("a"),
    b = w.add("b", false, 2500, 2500);
  b.team = 1;
  a.slot = 0;
  w.input("a", { slot: 0, fire: true });
  w.step(1 / 60);
  w.input("a", { slot: 0 });
  step(w, 0.28);
  b.x = a.x;
  b.y = a.y - 110;
  step(w, 0.04);
  assert.ok(b.hp < 26500);
  const hp = b.hp;
  step(w, 0.25);
  assert.equal(b.hp, hp);
  const c = w.add("c", false, a.x, a.y - 100);
  c.team = 1;
  step(w, 0.1);
  assert.equal(c.hp, 26500);
  for (let t = 0; t <= 2; t += 0.01) {
    const pose = actorLocalPose(
      data,
      { ...a, clipStart: 0, attack: { slot: 0 } },
      t,
    );
    for (const [name, fields] of Object.entries(pose))
      if (name !== "$space")
        for (const value of Object.values(fields))
          assert.ok(Number.isFinite(value));
  }
});
