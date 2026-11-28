import {projectWarAttributes} from "../tools/build-armaments.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { actorLocalPose, visible } from "../public/skeleton.js";
import { validateProfile } from "../public/base-ui.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (world, seconds) => {
  for (let i = 0; i < Math.round(seconds * 120); i++) world.step(1 / 120);
};
test("live base attributes equal Greed source, including defenses and attack bonuses", () => {
  const source = JSON.parse(
    fs.readFileSync(
      new URL(
        "../public/assets/units/RGM_79/source-unit.json",
        import.meta.url,
      ),
    ),
  );
  Object.assign(source,projectWarAttributes(source));
  for (const key of [
    "stats",
    "shield",
    "sourceStats",
    "defenses",
    "attackBonuses",
  ])
    assert.deepEqual(data.unit[key], key === "stats" ? {...source.stats, hp: source.sourceStats.hp} : key === "shield" && source.shield ? {...source.shield, hp: source.shield.hp * 2} : source[key]);
});
test("melee first contact and effect occur at 0.24s, never before", () => {
  const w = new World(data, false),
    a = w.add("a"),
    b = w.add("b", false, 1600, 1650);
  b.team = 1;
  a.slot = 0;
  w.input("a", { slot: 0, fire: true });
  w.step(1 / 120);
  w.input("a", { slot: 0 });
  step(w, 0.23);
  assert.equal(b.hp, data.unit.stats.hp);
  assert.equal(w.events.filter((e) => e.type === "fire").length, 0);
  step(w, 0.02);
  assert.ok(b.hp < data.unit.stats.hp);
  assert.ok(w.events.some((e) => e.type === "fire" && e.slot === 0));
});
test("machine gun spends EN on reload only and displays its own kit", () => {
  const w = new World(data, false),
    a = w.add("a");
  Object.assign(a, { kit: "machine_gun", primarySlot: 3, slot: 3 });
  w.input("a", { slot: 3, fire: true });
  step(w, 0.55);
  assert.equal(a.en, data.unit.stats.en);
  assert.ok(a.lastShot[3] > 0);
  assert.equal(a.ammo[1], 0);
  w.input("a", { slot: 3, reload: true });
  step(w, 0.1);
  assert.ok(a.reload > 0);
  assert.equal(a.en, data.unit.stats.en - 60);
  w.input("a", { slot: 3 });
  step(w, 2.6);
  assert.equal(a.ammo[3], 30);
  assert.equal(
    visible(
      data.unit.layers.find((l) => l.name === "EF_90mmMG"),
      a,
      data,
    ),
    true,
  );
  assert.equal(
    visible(
      data.unit.layers.find((l) => l.name === "EF_BeamSprayGun"),
      a,
      data,
    ),
    false,
  );
  a.hp = 0;
  a.dead = 0.01;
  step(w, 0.02);
  assert.equal(a.kit, "machine_gun");
  assert.equal(a.primarySlot, 3);
});
test("bazooka direct and splash victims take damage once while allies are excluded", () => {
  const w = new World(data, false),
    a = w.add("a", false, 1000, 1000),
    b = w.add("b", false, 1000, 750),
    c = w.add("c", false, 1080, 750),
    ally = w.add("ally", false, 920, 750);
  b.team = c.team = 1;
  Object.assign(a, { kit: "bazooka", primarySlot: 4, slot: 4 });
  w.input("a", { slot: 4, fire: true });
  step(w, 0.01);
  w.input("a", { slot: 4 });
  step(w, 0.7);
  assert.ok(a.lastShot[4] >= 0);
  assert.ok(b.hp < data.unit.stats.hp);
  assert.ok(c.hp < data.unit.stats.hp);
  assert.equal(ally.hp, data.unit.stats.hp);
  const hp = b.hp;
  step(w, 0.2);
  assert.equal(b.hp, hp);
});
test("draw gesture reaches right rear and returns; kit validation rejects unknown weapons", () => {
  const a = {
    hp: 26500,
    slot: 1,
    clipStart: 0,
    switchStart: 1,
    switchUntil: 1.5,
  };
  const pose = actorLocalPose(data, a, 1.11),
    base = actorLocalPose(data, { ...a, switchUntil: 0 }, 1.11);
  assert.ok(pose.RightArm.dir - base.RightArm.dir > 65);
  assert.ok(pose.RightArm.dir - base.RightArm.dir < 100);
  assert.throws(() =>
    validateProfile({
      version: 1,
      unit: "RGM_79",
      name: "GM",
      main: 1,
      secondary: true,
      kit: "unknown",
    }),
  );
  assert.equal(data.weapons[1].clip, "Common_Shoot_A");
});
