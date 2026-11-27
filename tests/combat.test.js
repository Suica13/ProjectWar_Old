import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import {
  World,
  cleanInput,
  WEAPON_TUNING,
  TUNING,
  wrap,
  lockAimPoint,
} from "../public/simulation.js";
import { muzzlePosition, sample, actorPose } from "../public/skeleton.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
function setup() {
  const w = new World(data, false);
  w.muzzle = (a, s) => muzzlePosition(data, a, s, w.time);
  return w;
}
function advance(w, seconds) {
  for (let t = 0; t < seconds; t += 1 / 60) w.step(1 / 60);
}
test("extracted resources retain source hashes; all animation and weapon dependencies exist", () => {
  const m = JSON.parse(
    fs.readFileSync(
      new URL("../public/assets/import-manifest.json", import.meta.url),
    ),
  );
  for (const f of m.files) {
    const bytes = fs.readFileSync(
      new URL("../public/assets/" + f.file, import.meta.url),
    );
    assert.equal(
      crypto.createHash("sha256").update(bytes).digest("hex"),
      f.sha256,
    );
  }
  assert.equal(Object.keys(data.animations).length, 20);
  assert.equal(Object.keys(data.unit.sourceSkeleton).length, 14);
  assert.equal(data.unit.rig.version, 1);
  assert.deepEqual(
    data.weapons.map((w) => w.damagePerShot),
    [10000, 5000, 187.5, 906.25, 8500],
  );
});
test("screen-axis WASD normalizes diagonals and boost builds independent heat", () => {
  const w = setup(),
    a = w.add("a"),
    b = w.add("b", false, 600, 1750);
  w.input(a.id, { y: -1, aim: -Math.PI / 2 });
  w.input(b.id, { x: 1, y: -1, aim: -Math.PI / 2 });
  advance(w, 1);
  assert.ok(Math.abs(Math.hypot(b.x - 600, b.y - 1750) - (1750 - a.y)) < 0.01);
  const y = a.y;
  w.input(a.id, { y: -1, aim: -Math.PI / 2, boost: true });
  advance(w, 1);
  assert.ok(y - a.y > 300);
  assert.ok(a.heat >= 29);
  assert.equal(a.en, data.unit.stats.en);
  assert.equal(a.clip, "OnMoving");
});
test("lock tracks live targets and drops dead/out-of-range targets", () => {
  const w = setup(),
    a = w.add("a"),
    b = w.add("b", false, 1900, 1700);
  b.team=1;w.input(b.id,{x:.2,y:0,aim:0});
  w.input(a.id, { lock: b.id });
  advance(w, 1.2);
  assert.equal(a.lock, b.id);
  const origin = muzzlePosition(data,a,a.slot,w.time), lead = lockAimPoint(data,a,b,origin);
  assert.ok(Math.abs(wrap(a.angle - Math.atan2(lead.y - origin.y, lead.x - origin.x))) < 0.04);
  b.x = 50;
  b.y = 50;
  advance(w, 0.1);
  assert.equal(a.lock, null);
});
test("beam fires after native windup from animated muzzle and projectile hits", () => {
  const w = setup(),
    a = w.add("a"),
    b = w.add("b", false, 1600, 1600);
  b.team = 1;
  w.input(a.id, { slot: 1, fire: true, aim: -Math.PI / 2 });
  w.step(1 / 60);
  assert.equal(w.projectiles.length, 0);
  assert.equal(a.ammo[1], 0);
  w.input(a.id, { slot: 1 });
  advance(w, 0.08);
  assert.equal(w.projectiles.length, 0);
  advance(w, 0.9);
  assert.ok(b.hp < data.unit.stats.hp);
  assert.ok(a.lastShot[1] >= 0);
});
test("infinite vulcan keeps ammunition and never reloads or consumes spare magazines", () => {
  const w = setup(),
    a = w.add("a");
  w.input("a", { secondary: true });
  advance(w, 1.7);
  assert.equal(a.secondaryBarrel, 16);
  assert.equal(a.en, data.unit.stats.en);
  w.input("a", { slot: 0, reload: true });
  advance(w, 2);
  assert.equal(a.reload, 0);
  assert.equal(a.spareMagazines, 3);
});
test("EN gates beam fire without passive recovery; reload input has no effect", () => {
  const w = setup(),
    a = w.add("a");
  a.en = 10;
  a.lastEnergyUse = w.time;
  w.input("a", { slot: 1, fire: true, reload: true });
  advance(w, 0.4);
  assert.equal(a.lastShot[1], -10);
  assert.equal(a.reload, 0);
  w.input("a", { slot: 1 });
  advance(w, 2);
  assert.equal(a.en, 10);
  a.en = 25;
  const en = a.en;
  w.input("a", { slot: 1, fire: true });
  advance(w, 0.02);
  w.input("a", { slot: 1 });
  advance(w, 0.4);
  assert.ok(a.en < en);
  assert.ok(a.lastShot[1] > 0);
});

test("shield absorbs frontal damage, rear hits bypass and guarding prevents firing", () => {
  const w = setup(),
    a = w.add("a");
  a.angle = -Math.PI / 2;
  a.guarding = true;
  w.damage(a, null, data.weapons[2], Math.PI / 2);
  assert.equal(a.hp, 26500);
  assert.ok(a.shield < 8000);
  w.damage(a, null, data.weapons[1], -Math.PI / 2);
  assert.ok(a.hp < 26500);
  w.input(a.id, { guard: true, fire: true });
  advance(w, 0.5);
  assert.equal(a.ammo[1], 0);
  assert.equal(a.clip, "Guard");
});
test("saber uses original MOD active window and damages the front arc once per swing", () => {
  const w = setup(),
    a = w.add("a"),
    b = w.add("b", false, 1600, 1640),
    c = w.add("c", false, 1600, 1860);
  b.team = c.team = 1;
  w.input(a.id, { slot: 0 });
  advance(w, 0.4);
  w.input(a.id, { slot: 0, fire: true });
  w.step(1 / 60);
  w.input(a.id, { slot: 0 });
  advance(w, 0.08);
  assert.equal(b.hp, 26500);
  assert.equal(
    w.events.some((e) => e.type === "fire" && e.slot === 0),
    false,
  );
  advance(w, 0.6);
  assert.ok(b.hp < 26500);
  assert.equal(
    w.events.some((e) => e.type === "fire" && e.slot === 0),
    true,
  );
  assert.equal(c.hp, 26500);
  const hp = b.hp;
  advance(w, 0.4);
  assert.equal(b.hp, hp);
  advance(w, 1.3);
  assert.equal(a.attack, null);
});
test("destroyed units respawn and input cannot assign health or position", () => {
  const w = setup(),
    a = w.add("a");
  w.input("a", { hp: 999999, x: 100000, y: Infinity, slot: 99, aim: NaN });
  assert.equal(a.hp, 26500);
  assert.equal(a.input.x, 1);
  assert.equal(a.input.y, 1);
  assert.equal(a.input.slot, 1);
  a.hp = 1;
  w.damage(a, null, data.weapons[1], 0);
  assert.equal(a.clip, "Common_Dead");
  advance(w, 32.7);
  assert.equal(a.hp, 26500);
});
test("all clips sample finite transforms; muzzle rotates with actor", () => {
  for (const clip of Object.values(data.animations))
    for (const t of [0, clip.duration / 2, clip.duration])
      for (const fields of Object.values(sample(clip, t)))
        for (const value of Object.values(fields))
          assert.ok(Number.isFinite(value));
  const w = setup(),
    a = w.add("a");
  for (let slot = 1; slot < 3; slot++) {
    const p = muzzlePosition(data, a, slot, 0);
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    assert.ok(Math.hypot(p.x - a.x, p.y - a.y) < 100);
  }
});

test("WASD axes do not rotate with aiming or target lock, and facing respects Duel turn speed", () => {
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const w = setup(),
      a = w.add("a");
    w.input(a.id, { y: -1, aim: angle });
    w.step(1 / 60);
    assert.equal(a.x, 1600);
    assert.ok(a.y < 1750);
    assert.ok(
      Math.abs(wrap(a.angle + Math.PI / 2)) <=
        (data.unit.duel.moveRotateSpeed * Math.PI) / 180 / 60 + 1e-9,
    );
    const x = a.x,
      y = a.y;
    const b = w.add("b", false, 1900, 1800);
    b.team = 1;
    w.input(a.id, { x: 1, lock: b.id });
    w.step(1 / 60);
    assert.ok(a.x > x);
    assert.ok(Math.abs(a.y - y) < 4);
    assert.equal(a.lock, b.id);
  }
});
test("beam recovery uses Duel action phases; vulcans preserve locomotion", () => {
  const w = setup(),
    a = w.add("a");
  w.input("a", { slot: 1, fire: true });
  w.step(1 / 60);
  w.input("a", { slot: 1 });
  advance(w, 0.5);
  assert.equal(a.attack, null);
  assert.equal(a.clip, "Common_Idle");
  w.input("a", { slot: 1, secondary: true, y: -1 });
  advance(w, 1.2);
  assert.equal(a.clip, "OnMovingWalk");
});

test("all imported animation durations and keyframes match ProjectGreed source at 1x", () => {
  for (const [name, clip] of Object.entries(data.animations)) {
    const source = JSON.parse(
      fs.readFileSync(
        new URL(
          "../public/assets/animations/" + name + ".json",
          import.meta.url,
        ),
      ),
    );
    assert.equal(JSON.stringify(clip), JSON.stringify(source));
    for (const t of [0.1, 0.25, 0.6, 0.9]) {
      const a = { clip: name, clipStart: 10, hp: 26500, attack: true };
      assert.deepEqual(
        JSON.parse(JSON.stringify(actorPose(data, a, 10 + t))),
        JSON.parse(
          JSON.stringify(
            sample(source, Math.min(10 + t - 10, source.duration)),
          ),
        ),
      );
    }
  }
});
