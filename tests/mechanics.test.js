import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World, intercept } from "../public/simulation.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, s) => {
  for (let t = 0; t < s; t += 1 / 60) w.step(1 / 60);
};
test("circles separate on spawn and cannot walk through another unit", () => {
  const w = new World(data, false),
    a = w.add("a", false, 1000, 1000),
    b = w.add("b", false, 1000, 1000);
  w.step(1 / 60);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 63.99);
  w.input("a", { x: 1 });
  step(w, 2);
  assert.ok(a.x < b.x);
  assert.ok(b.x - a.x >= 63.99);
});
test("boost has one start per press, full overheat recovery and no held-key restart", () => {
  const w = new World(data, false),
    a = w.add("a");
  w.input("a", { x: 1, boost: true });
  step(w, 0.4);
  assert.equal(w.events.filter((e) => e.type === "boostStart").length, 1);
  a.heat = data.unit.boostCapacity-.1;
  step(w, 0.1);
  assert.equal(a.overheated, true);
  assert.equal(a.boosting, false);
  step(w, 4.5);
  assert.equal(a.overheated, false);
  assert.equal(a.boosting, false);
  w.input("a", { x: -1 });
  step(w, 0.1);
  w.input("a", { x: -1, boost: true });
  step(w, 0.1);
  assert.equal(a.boosting, true);
});
test("guard coexists with boost without stopping propulsion", () => {
  const w = new World(data, false),
    a = w.add("a");
  w.input("a", { x: 1, guard: true });
  step(w, 0.1);
  assert.equal(a.guarding, true);
  w.input("a", { x: 1, guard: true, boost: true });
  step(w, 0.1);
  assert.equal(a.boosting, true);
  assert.equal(a.guarding, true);
  step(w, 0.5);
  assert.equal(a.boosting, true);
  assert.equal(a.guarding, true);
  const guardedSpeed = a.walkSpeed;
  w.input("a", { x: 1, boost: true });
  step(w, 0.2);
  assert.equal(a.guarding, false);
  w.input("a", { x: 1, boost: true, guard: true });
  step(w, 0.2);
  assert.equal(a.boosting, true);
  assert.equal(a.guarding, true);
  assert.ok(a.walkSpeed >= guardedSpeed * 0.95);
  w.input("a", { x: 1, guard: true });
  step(w, 0.1);
  assert.equal(a.boosting, false);
  assert.equal(a.guarding, true);
});

test("projectiles overtake boosting units while retaining native lifetime", () => {
  for (const weapon of data.weapons.slice(1)) {
    assert.ok(
      weapon.tuning.speed >
        data.unit.duel.boostStartForceSpeed * data.unit.duel.worldScale * 2,
    );
    if (weapon.duel)
      assert.equal(
        weapon.tuning.range / weapon.tuning.speed,
        weapon.duel.bulletLifetime,
      );
  }
});

test("DP staggers, knocks down, blocks actions and grants recovery protection", () => {
  const w = new World(data, false),
    a = w.add("a");
  const weapon = {
    ...data.weapons[2],
    nativePayload: { DpDamage: 900 },
    damageComponents: { shell: 1 },
  };
  w.damage(a, null, weapon, 0);
  assert.equal(a.stun, "daze");
  const x = a.x;
  w.input("a", { x: 1, fire: true });
  step(w, 0.2);
  assert.equal(a.x, x);
  assert.equal(a.en, data.unit.stats.en);
  w.damage(a, null, weapon, 0);
  assert.equal(a.stun, "down");
  step(w, 2.6);
  assert.equal(a.stun, null);
  assert.equal(a.dp, 0);
  w.damage(a, null, weapon, 0);
  assert.equal(a.dp, 0);
  step(w, 3);
  w.damage(a, null, weapon, 0);
  assert.equal(a.stun, "daze");
});
test("switch changes weapon immediately and suppresses firing until ready", () => {
  const w = new World(data, false),
    a = w.add("a");
  w.input("a", { slot: 0, fire: true });
  step(w, 0.1);
  assert.equal(a.slot, 0);
  assert.equal(a.attack, null);
  step(w, 0.6);
  assert.equal(a.slot, 0);
  assert.equal(a.attack.slot, 0);
  assert.equal(data.switchAnimation.duration, 0.2);
  assert.ok(data.switchAnimation.curves.RightArm.dir.length > 0);
});
test("lead intercept matches travel time and rejects unreachable target", () => {
  const p = intercept({ x: 0, y: 0 }, { x: 100, y: 0, vx: 0, vy: 30 }, 100);
  assert.ok(p.y > 0);
  assert.ok(Math.abs(Math.hypot(p.x, p.y) - 100 * p.t) < 1e-8);
  assert.equal(
    intercept({ x: 0, y: 0 }, { x: 100, y: 0, vx: 200, vy: 0 }, 100),
    null,
  );
});
