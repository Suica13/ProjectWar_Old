import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World, movementVelocity } from "../public/simulation.js";
import { unitData } from "../public/catalog.js";
import { actorLocalPose, muzzlePosition } from "../public/skeleton.js";
import { CombatEffects } from "../public/effects.js";
import { BattleAudio } from "../public/audio.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
test("BattleUniverse movement differentiates models and keeps finite boost acceleration", () => {
  for (const [id, walk, boost, turn] of [
    ["RGM_79", .65, 1.4, 1.75],
    ["MS_06F", .55, 1.1, 1.5],
    ["MS_09", .65, 1.8, 1.75],
    ["RGM_79_G", .65, 1.25, 1.55],
    ["RX_78_1", .65, 1.55, 2],
  ]) {
    const u = unitData(data, id).unit,
      a = { angle: 0, boosting: false };
    assert.ok(Number.isFinite(u.mobility.moveRotateSpeed)&&u.mobility.moveRotateSpeed>0);
    assert.ok(Math.abs(movementVelocity(u, a, { x: 1, y: 0 }).x-(u.mobility.moveSpeed*240))<1e-8);
    assert.ok(Math.abs(
      movementVelocity(u, { ...a, boosting: true, boostAge: 2 }, { x: 1, y: 0 })
        .x-(u.mobility.boostSpeed*240))<1e-8
    );
    const d = u.mobility;
    assert.ok(
      Number.isFinite(
        movementVelocity(
          u,
          {
            ...a,
            boosting: true,
            boostAge:
              d.boostStartForceAccelerationTime + d.boostStartForceHoldTime,
          },
          { x: 1, y: 0 },
        ).x,
      ),
    );
  }
});
test("Dom glides with looping propulsion while Zaku retains footsteps", () => {
  for (const id of ["MS_06F", "MS_09"]) {
    const w = new World(data, false),
      a = w.add(id, false, 1600, 1600, id);
    a.moving = true;
    a.walkStart = 0;
    const audio = new BattleAudio(data),
      played = [];
    audio.play = (s) => {
      played.push(s.file);
      return { stop() {} };
    };
    audio.update([a], a, 0.2, true);
    audio.update([a], a, 0.26, true);
    assert.deepEqual(played, [id === "MS_09" ? "sounds/duel-Boost_1.ogg" : "sounds/duel-MechFoot_2.ogg"]);
  }
});
test("buffered second slash cancels recovery and begins from the previous sampled pose", () => {
  const w = new World(data, false),
    a = w.add("a", false, 1600, 1600, "RX_78_1");
  a.slot = a.input.slot = 0;
  w.input(a.id, { slot: 0, fire: true });
  w.step(1 / 60);
  const start = a.clipStart;
  while (w.time - start < 0.3) w.step(1 / 60);
  w.input(a.id, { slot: 0, fire: false });
  w.input(a.id, { slot: 0, fire: true });
  w.input(a.id, { slot: 0, fire: false });
  while (a.attack.comboIndex === 0) w.step(1 / 60);
  assert.ok(w.time - start < 0.55);
  assert.equal(a.attack.comboIndex, 1);
  const d = unitData(data, a),
    pose = actorLocalPose(d, a, w.time);
  const old = {
    ...a,
    attack: { ...a.attack, comboIndex: 0 },
    clipStart: start,
    meleeTransition: null,
  };
  const before = actorLocalPose(d, old, w.time);
  for (const bone of Object.keys(before))
    for (const field of ["x", "y", "dir", "height"])
      assert.ok(
        Math.abs((pose[bone]?.[field] || 0) - (before[bone]?.[field] || 0)) <
          1e-8,
      );
});
test("every muzzle flash follows moving elevated actor including independent secondary fire", () => {
  for (const slot of [1, 2]) {
    const d = structuredClone(data),
      w = new World(d, false),
      a = w.add("a");
    a.elevation = 8;
    const ids = d.weapons[slot].muzzleEffects;
    for (const id of ids) {
      Object.assign(d.effects[id], {
        attached: false,
        offset: { x: 0, y: 0 },
        drift: 0,
      });
    }
    const images = Object.fromEntries(
      ids.map((id) => [
        "effects/" + d.effects[id].texture,
        { width: 256, height: 32 },
      ]),
    );
    const effects = new CombatEffects(d, images, { play() {} });
    effects.ingest(
      [{ type: "fire", id: 1, actor: "a", slot, x: 0, y: 0, t: 0, barrel: 1 }],
      0,
      a,
      false,
    );
    a.x += 150;
    a.y += 70;
    a.angle = 0.6;
    const translations = [],
      ctx = {
        save() {},
        restore() {},
        translate: (x, y) => translations.push({ x, y }),
        rotate() {},
        scale() {},
        drawImage() {},
        globalAlpha: 1,
      };
    effects.draw(ctx, [a], 0.05, a, false);
    const expected = muzzlePosition(
      d,
      { ...a, secondaryBarrel: 1 },
      slot,
      0.05,
    );
    expected.y -= 8;
    assert.ok(translations.length > 0);
    assert.deepEqual(translations[0], expected);
  }
});
