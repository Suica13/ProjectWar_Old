import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import {
  sample,
  actorPose,
  muzzlePosition,
  drawActor,
  OverheatSmoke,
} from "../public/skeleton.js";
import {
  effectFrame, effectDuration,
  eventEffects,
  CombatEffects,
  drawProjectile,
} from "../public/effects.js";
import { BattleAudio } from "../public/audio.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const advance = (w, s) => {
  for (let t = 0; t < s; t += 1 / 60) w.step(1 / 60);
};
test("native leg keyframes are not scaled or remapped by aim", () => {
  const a = {
    clip: "OnMovingWalk",
    clipStart: 0,
    walkStart: 0,
    moving: true,
    hp: 26500,
    angle: 0,
    moveAngle: 0,
  };
  for (const angle of [0, Math.PI / 2, Math.PI])
    for (const t of [0.1, 0.25, 0.5, 0.75]) {
      const pose = actorPose(data, { ...a, moveAngle: angle }, t),
        native = sample(data.animations.OnMovingWalk, t);
      for (const bone of ["RightFoot", "LeftFoot", "LeftLeg", "RightLeg"])
        assert.deepEqual(pose[bone], native[bone] || {});
    }
});

test("all RGM-79 effect dependencies, sprites and sounds are self-contained", () => {
  for (const e of Object.values(data.effects)) {
    assert.ok(
      fs.existsSync(
        new URL("../public/assets/effects/" + e.texture, import.meta.url),
      ),
    );
    const duration=effectDuration(e);assert.ok(duration > 0);
    assert.equal(effectFrame(e, -0.01), null);
    assert.equal(effectFrame(e, 0), e.startFrame);
    assert.equal(effectFrame(e, duration), null);
    assert.equal(effectFrame(e, duration - 0.001), e.endFrame);
    for (const s of e.sounds)
      assert.ok(
        fs.existsSync(
          new URL(
            "../public/assets/" + s.file.replace("../", ""),
            import.meta.url,
          ),
        ),
      );
  }
  assert.equal(data.audio.footstep.file, "sounds/MechFoot_1.ogg");
  for (const [slot, w] of data.weapons.entries())
    for (const id of eventEffects(data, { type: "fire", slot }))
      assert.ok(data.effects[id]);
});
test("fire event uses the animated muzzle and hit event carries the native effect and surface contact", () => {
  const w = new World(data, false),
    a = w.add("a"),
    b = w.add("b", false, 1600, 1600);
  b.team = 1;
  w.muzzle = (a, s) => muzzlePosition(data, a, s, w.time);
  w.input("a", { slot: 1, fire: true });
  w.step(1 / 60);
  w.input("a", { slot: 1 });
  advance(w, 0.27);
  const e = w.events.find((e) => e.type === "fire");
  assert.ok(e);
  assert.notEqual(e.x, a.x);
  advance(w, 0.25);
  const hit = w.events.find((e) => e.type === "hit");
  assert.equal(hit.effect, data.weapons[1].hitEffect);
  assert.ok(Math.abs(Math.hypot(hit.x - b.x, hit.y - b.y) - 40) < 1e-6);
});
test("death effect survives transport event expiry, waits for source delay and sounds only once", () => {
  const calls = [],
    audio = { play: (...args) => calls.push(args) },
    images = {};
  for (const e of Object.values(data.effects))
    images["effects/" + e.texture] = { width: e.frames * 64, height: 64 };
  const ctx = {
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    scale() {},
    drawImage() {},
  };
  const fx = new CombatEffects(data, images, audio),
    e = { id: 1, type: "destroy", t: 0, x: 0, y: 0 };
  fx.ingest([e], 0, null, true);
  fx.ingest([e], 0.1, null, true);
  fx.ingest([], 1, null, true);
  fx.draw(ctx, [], 1, null, true);
  assert.equal(fx.drawn, 0);
  assert.equal(calls.length, 1);
  fx.draw(ctx, [], 2.05, null, true);
  assert.equal(fx.drawn, 1);
  assert.equal(calls.length, 2);
  fx.draw(ctx, [], 2.1, null, true);
  assert.equal(calls.length, 2);
  fx.draw(ctx, [], 3.2, null, true);
  assert.equal(fx.drawn, 0);
});
test("projectiles draw imported PNGs with native scale instead of vector lines", () => {
  const draws = [],
    scales = [],
    ctx = {
      save() {},
      restore() {},
      translate() {},
      rotate() {},
      scale: (...a) => scales.push(a),
      drawImage: (...a) => draws.push(a),
    };
  const image = { width: 16, height: 32 };
  drawProjectile(
    ctx,
    data,
    { "projectiles/MG_1.png": image },
    { slot: 2, life: 1, speed: 1800, x: 0, y: 0, angle: 0 },
  );
  assert.equal(draws[0][0], image);
  assert.equal(scales[0][0], data.weapons[2].projectile.scale * 2.6);
});
test("walking legs retain their clock during shooting; boosting and death stop footsteps", () => {
  const w = new World(data, false),
    a = w.add("a");
  w.input("a", { y: -1, slot: 1 });
  advance(w, 0.3);
  const start = a.walkStart;
  w.input("a", { y: -1, slot: 1, fire: true });
  w.step(1 / 60);
  assert.equal(a.walkStart, start);
  const pose1 = actorPose(data, a, w.time),
    pose2 = actorPose(data, a, w.time + 0.1);
  assert.notEqual(pose1.LeftFoot.y, pose2.LeftFoot.y);
  assert.equal(a.clip, "Common_Shoot_A");
  const audio = new BattleAudio(data);
  let steps = 0;
  audio.play = () => {
    steps++;
    return { stop() {} };
  };
  const walker = { ...a, walkStart: 0 };
  audio.update([walker], walker, 0.2, true);
  audio.update([walker], walker, 0.26, true);
  assert.equal(steps, 1);
  audio.update([walker], walker, 0.3, true);
  assert.equal(steps, 1);
  audio.update([walker], walker, 0.9, true);
  assert.equal(steps, 2);
  audio.update([{ ...walker, boosting: true }], walker, 0.8, true);
  assert.equal(audio.steps.size, 0);
  audio.update([{ ...walker, hp: 0 }], walker, 1.25, true);
  assert.equal(audio.steps.size, 0);
  assert.equal(audio.loops.size, 0);
});


test("overheat puffs stay in world space and start only after tackle",()=>{
  const smoke=new OverheatSmoke();
  const actor={id:"player",unitId:"RGM_79",x:100,y:100,angle:0,hp:100,shield:100,slot:1,kit:"beam_spray",overheated:true,attack:{skill:true},clip:"Common_Idle",clipStart:0};
  smoke.update(data,[actor],1);assert.equal(smoke.particles.length,0);
  actor.attack=null;smoke.update(data,[actor],1.1);assert.equal(smoke.particles.length,2);
  const first={...smoke.particles[0]};
  actor.x+=500;actor.y+=200;actor.angle=Math.PI;
  smoke.update(data,[actor],1.2);assert.deepEqual(smoke.particles[0],first);
  assert.ok(Math.abs(smoke.particles[2].x-first.x)>400);
  actor.overheated=false;smoke.update(data,[actor],1.3);assert.equal(smoke.particles.length,4);
  smoke.update(data,[actor],2);assert.equal(smoke.particles.length,0);
  actor.overheated=true;smoke.update(data,[actor],2.1);smoke.clear();assert.equal(smoke.particles.length,0);
});
