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
  const a = { angle: 0, boosting: false, shield: 0 };
  const front = movementVelocity(data.unit, a, { x: 1, y: 0 }),
    back = movementVelocity(data.unit, a, { x: -1, y: 0 });
  assert.ok(Math.abs(front.x - data.unit.mobility.moveSpeed*240) < 1e-6);
  assert.ok(Math.abs(back.x + front.x*data.unit.mobility.moveBackSpeedModifier) < 1e-6);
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
