import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  actorLocalPose,
  runtimePose,
  muzzlePosition,
} from "../public/skeleton.js";
import { movementDirection, locomotionKey } from "../public/animation-state.js";
import { movementVelocity, World } from "../public/simulation.js";
import {
  scalars,
  parseUnityClip,
  parseUnityRig,
} from "../tools/duel-catalog.mjs";
import { migrateRig } from "../public/rig.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const converted = structuredClone(data);
migrateRig(converted.unit);
test("Greed unit stats and archived Duel standard weapon values are imported", () => {
  const raw = fs.readFileSync(
    new URL(
      "../public/assets/units/RGM_79/source-duel.prefab",
      import.meta.url,
    ),
    "utf8",
  );
  const cfg = scalars(
    raw
      .split("m_EditorClassIdentifier: Assembly-CSharp::UnitStatus")[1]
      .split("--- !u!")[0],
  );
  for (const [k, v] of Object.entries(cfg)) assert.equal(data.unit.duel[k], v);
  assert.equal(data.unit.stats.hp, 26500);
  assert.equal(data.unit.shield.hp, 8000);
  assert.equal(data.weapons[1].damagePerShot,5000);
  assert.equal(data.weapons[2].damagePerShot,187.5);
  assert.equal(data.weapons[1].energyCost,25);
  assert.equal(data.weapons[2].energyCost,0);
  assert.deepEqual(
    data.weapons[0].combos.map((c) => +c.animationDuration.toFixed(2)),
    [1.36, 1.52],
  );
});
test("Duel priority, explicit original-MOD fallback, and eight movement states are executable", () => {
  const map = data.runtimeAnimations;
  assert.equal(map.Common_Idle.source.project, "ProjectDuel");
  assert.equal(map.Common_Dodge_L.space, "legacy-model");
  for (const kind of ["Walk", "Boost"])
    for (const dir of ["Front", "Back", "Left", "Right"])
      assert.equal(map[kind + dir].source.project, "ProjectDuel");
  assert.equal(map.WalkBack.reverse, true);
  assert.equal(map.WalkLeft.reverse, true);
  for (const [key, clip] of Object.entries(map))
    for (const t of [0, clip.duration * 0.31, clip.duration]) {
      const pose = runtimePose(converted, key, t, false);
      for (const [bone, fields] of Object.entries(pose))
        if (bone !== "$space")
          for (const value of Object.values(fields))
            assert.ok(Number.isFinite(value), key + ":" + bone);
    }
});
test("four relative movement directions never rotate the camera or input axes", () => {
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2])
    for (const [delta, direction] of [
      [0, "Front"],
      [Math.PI / 2, "Right"],
      [Math.PI, "Back"],
      [-Math.PI / 2, "Left"],
    ]) {
      const a = {
        angle,
        moveAngle: angle + delta,
        moving: true,
        boosting: false,
      };
      assert.equal(movementDirection(a), direction);
      assert.equal(locomotionKey(a), "Walk" + direction);
      assert.equal(
        locomotionKey({ ...a, boosting: true }),
        "Boost" + direction,
      );
    }
  const a = { angle: 0, boosting: false, shield: 1000 };
  const front = movementVelocity(data.unit, a, { x: 1, y: 0 }),
    back = movementVelocity(data.unit, a, { x: -1, y: 0 });
  assert.ok(Math.abs(front.x - 7.5 * 26) < 1e-6);
  assert.ok(Math.abs(back.x + front.x * 0.8) < 1e-6);
});
test("source clips retain their Hermite keys and source hierarchy for retargeting", () => {
  const rig = parseUnityRig(
    fs.readFileSync(
      new URL("../public/assets/rig/source-framework.prefab", import.meta.url),
      "utf8",
    ),
  );
  const clip = parseUnityClip(
    fs.readFileSync(
      new URL(
        "../public/assets/animations/duel/Common_Walk_LR_A.anim",
        import.meta.url,
      ),
      "utf8",
    ),
    rig,
  );
  assert.deepEqual(
    data.runtimeAnimations.WalkRight.curves,
    JSON.parse(JSON.stringify(clip.curves)),
  );
  assert.equal(rig.ArmR.parent, "Body");
  assert.equal(converted.unit.skeleton.Head.parent, "Body");
});
test("Greed attack bonuses and defenses determine live damage", () => {
  const w = new World(data, false),
    a = w.add("a");
  w.damage(a, null, data.weapons[1], 0);
  const expected = Math.round(5000 * 1.2 * 0.95);
  assert.equal(a.hp, 26500 - expected);
  assert.ok(Math.abs(a.dp - (250 * 1.25 * 0.9 - 15)) < 1e-9);
});
test("directional lower body remains active during shooting; all weapon mounts stay finite", () => {
  const w = new World(data, false),
    a = w.add("a");
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const base = { ...a, moving: true, walkStart: 0, moveAngle: angle };
    const walk = actorLocalPose(data, base, 0.2),
      shoot = actorLocalPose(
        data,
        { ...base, attack: { slot: 1 }, clipStart: 0 },
        0.2,
      );
    for (const bone of [
      "Pelvis",
      "LeftLeg",
      "RightLeg",
      "LeftFoot",
      "RightFoot",
    ])
      assert.deepEqual(walk[bone], shoot[bone]);
    for (const slot of [1, 2]) {
      const p = muzzlePosition(data, base, slot, 0.2);
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
    }
  }
});
