import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { actorLocalPose, sample, transform } from "../public/skeleton.js";
import { World } from "../public/simulation.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
test("live skeleton and layers equal original Greed model, including the independent sword track", () => {
  const source = JSON.parse(
    fs.readFileSync(
      new URL(
        "../public/assets/units/RGM_79/source-unit.json",
        import.meta.url,
      ),
    ),
  );
  assert.deepEqual(data.unit.skeleton, source.skeleton);
  const names=new Set(source.layers.map(l=>l.name));const geometry=layers=>layers.filter(l=>names.has(l.name)).map(({visibleWhen,hidden,shieldHitbox,...l})=>l).sort((a,b)=>a.name.localeCompare(b.name));assert.deepEqual(geometry(data.unit.layers), geometry(source.layers));
  const w = new World(data, false),
    a = w.add("a");
  a.slot = 0;
  for (
    let comboIndex = 0;
    comboIndex < data.weapons[0].combos.length;
    comboIndex++
  )
    for (let t = 0; t < 1.36; t += 1 / 144) {
      const pose = actorLocalPose(
        data,
        { ...a, clipStart: 0, attack: { slot: 0, comboIndex } },
        t,
      );
      const combo = data.weapons[0].combos[comboIndex];
      const raw = sample(
        data.animations[data.weapons[0].combos[comboIndex].clip],
        t < combo.hitStart ? (t / combo.hitStart) * combo.sourceWindup : combo.sourceWindup + (t - combo.hitStart) * 1.25,
      );
      assert.deepEqual(pose, raw);
      const sword = data.unit.layers.find((l) => l.name === "EF_BeamSaber_A");
      assert.deepEqual(
        transform(data.unit, sword, a.angle, pose),
        transform(source, sword, a.angle, raw),
      );
    }
});
test("native melee fades to idle rather than cutting at the end", () => {
  const w = new World(data, false),
    a = w.add("a");
  Object.assign(a, {
    slot: 0,
    lastMeleeEnd: 2,
    lastMeleeCombo: 0,
    clipStart: 0,
  });
  const before = actorLocalPose(data, a, 2),
    mid = actorLocalPose(data, a, 2.07),
    after = actorLocalPose(data, a, 2.15);
  assert.notDeepEqual(before.RightWeapon, mid.RightWeapon);
  assert.notDeepEqual(mid.RightWeapon, after.RightWeapon);
});
test("native curves produce distinct poses between simulation ticks at 1.25x melee speed", () => {
  const a = {
    hp: 26500,
    clipStart: 0,
    slot: 0,
    attack: { slot: 0, comboIndex: 0 },
  };
  assert.notDeepEqual(
    actorLocalPose(data, a, 0.3).RightWeapon,
    actorLocalPose(data, a, 0.3 + 1 / 144).RightWeapon,
  );
});

test("legacy switch gesture keeps hand and saber rigidly paired and preserves walking legs", () => {
  const world = new World(data, false),
    a = world.add("switch");
  const armLayer = { bone: "RightArm" },
    swordLayer = data.unit.layers.find((l) => l.name === "EF_BeamSaber_A");
  for (const slot of [0, 1]) {
    Object.assign(a, {
      slot,
      moving: true,
      walkStart: 0,
      switchStart: 1,
      switchUntil: 1.5,
    });
    for (const t of [1, 1.1, 1.2, 1.35, 1.499999, 1.5]) {
      const plain = actorLocalPose(data, { ...a, switchUntil: 0 }, t);
      const pose = actorLocalPose(data, a, t);
      for (const name of [
        "Pelvis",
        "LeftLeg",
        "RightLeg",
        "LeftFoot",
        "RightFoot",
      ])
        assert.deepEqual(pose[name], plain[name]);
      const hand = transform(data.unit, armLayer, a.angle, pose);
      const blade = transform(data.unit, swordLayer, a.angle, pose);
      const oldHand = transform(data.unit, armLayer, a.angle, plain);
      const oldBlade = transform(data.unit, swordLayer, a.angle, plain);
      assert.ok(
        Math.abs(
          Math.hypot(blade.x - hand.x, blade.y - hand.y) -
            Math.hypot(oldBlade.x - oldHand.x, oldBlade.y - oldHand.y),
        ) < 1e-8,
      );
      assert.ok(
        Math.abs(
          blade.rotation -
            hand.rotation -
            (oldBlade.rotation - oldHand.rotation),
        ) < 1e-8,
      );
      if (t === 1 || t === 1.5) assert.deepEqual(pose, plain);
      if (t === 1.2) assert.notDeepEqual(pose.RightArm, plain.RightArm);
      if (t > 1.49)
        assert.ok(Math.abs(pose.RightArm.dir - plain.RightArm.dir) < 1e-3);
    }
  }
});
