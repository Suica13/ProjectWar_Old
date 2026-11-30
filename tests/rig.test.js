import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  localizePose,
  resolveRig,
  BONE_NAMES,
  migrateRig,
} from "../public/rig.js";
import {
  sample,
  actorLocalPose,
  transform,
  muzzlePosition,
} from "../public/skeleton.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
// Compatibility tests for the archived converter; live rendering uses the flat source rig.
migrateRig(data.unit);
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-8, `${a} != ${b}`);
test("directional locomotion selects authored poses without rotating the pelvis by travel angle", () => {
  const a = {
    clip: "OnMovingWalk",
    clipStart: 0,
    walkStart: 0,
    hp: 26500,
    angle: 0,
    moving: true,
  };
  for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const p = resolveRig(
      data.unit,
      actorLocalPose(data, { ...a, moveAngle: angle }, 0.25),
    );
    assert.ok(Math.abs(p.Crotch.dir) < 30);
  }
});
test("Duel names and parent-local hierarchy bind head, arms, feet and weapon mounts", () => {
  const s = data.unit.skeleton;
  assert.equal(s.Head.parent, "Body");
  assert.equal(s.ArmR.parent, "Body");
  assert.equal(s.ArmR_WeaponRoot.parent, "ArmR");
  assert.equal(s.Head_WeaponRoot.parent, "Head");
  assert.equal(s.FootL.parent, "LegL");
  assert.equal(s.LegL.parent, "Crotch");
  const neutral = resolveRig(data.unit, { $space: "local" });
  const moved = resolveRig(data.unit, {
    $space: "local",
    Body: { x: 10, y: 20, dir: 90 },
  });
  close(moved.Head.x, 10);
  close(moved.Head.y, 20);
  close(moved.Head.dir, 90);
  close(moved.ArmR_WeaponRoot.dir, 90);
  close(moved.ArmR_WeaponRoot.x, 10);
  close(moved.ArmR_WeaponRoot.y, 11);
  close(moved.Crotch.dir, neutral.Crotch.dir);
  const arm = resolveRig(data.unit, { $space: "local", ArmR: { dir: 45 } });
  close(arm.ArmR_WeaponRoot.dir, 45);
  close(arm.Head.dir, 0);
});
test("all original MOD keyed bones retain exact world transforms after local conversion", () => {
  for (const clip of Object.values(data.animations).filter(c=>Object.keys(c.curves||{}).every(b=>data.unit.sourceSkeleton[b])))
    for (const time of [0, 0.1, 0.25, 0.6, clip.duration]) {
      const raw = sample(clip, time),
        world = resolveRig(data.unit, localizePose(data.unit, raw));
      for (const [old, p] of Object.entries(raw)) {
        const bind = data.unit.sourceSkeleton[old],
          v = world[BONE_NAMES[old]];
        close(v.x, bind.x + (p.x || 0));
        close(v.y, bind.y + (p.y || 0));
        close(
          v.dir,
          (bind.endDirOffset || 0) + (bind.drawDirOffset || 0) + (p.dir || 0),
        );
      }
    }
});
test("switch animation propagates to attached gun and head and keeps muzzle finite", () => {
  const a = {
    clip: "Common_Idle",
    clipStart: 0,
    hp: 26500,
    angle: 0,
    x: 1000,
    y: 1000,
    slot: 1,
    ammo: [0, 8, 60],
    switchStart: 0,
    switchUntil: 0.2,
  };
  const pose = actorLocalPose(data, a, 0.05),
    world = resolveRig(data.unit, pose);
  close(world.ArmR_WeaponRoot.dir, world.ArmR.dir);
  assert.notEqual(world.ArmR.dir, 0);
  const layer = data.unit.layers.find((l) => l.name === "EF_BeamSprayGun");
  assert.equal(layer.bone, "ArmR_WeaponRoot");
  const t = transform(data.unit, layer, a.angle, pose),
    m = muzzlePosition(data, a, 1, 0.05);
  assert.ok(
    Number.isFinite(t.rotation) && Number.isFinite(m.x) && Number.isFinite(m.y),
  );
});
