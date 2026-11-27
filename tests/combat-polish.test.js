import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { actorLocalPose, muzzlePosition } from "../public/skeleton.js";
import { BattleAudio } from "../public/audio.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, n) => {
  for (let i = 0; i < n; i++) w.step(1 / 60);
};
test("final melee clicks cannot leave a delayed third slash", () => {
  const w = new World(data, false),
    a = w.add("a", false, 1600, 1600, "RX_78_1");
  a.slot = a.input.slot = 0;
  w.input(a.id, { slot: 0, fire: true });
  step(w, 35);
  assert.equal(a.attack.comboIndex, 1);
  for (let i = 0; i < 20; i++) {
    w.input(a.id, { slot: 0, fire: i % 2 === 0 });
    step(w, 1);
  }
  w.input(a.id, { slot: 0, fire: false });
  for (let i = 0; i < 300; i++) {
    step(w, 1);
    assert.ok(!a.attack || a.attack.comboIndex === 1);
  }
  assert.equal(a.attack, null);
  assert.equal(a.meleeBuffered, false);
});
test("reload poses follow normalized reload progress for short and long reloads", () => {
  const w = new World(data, false),
    a = w.add("a");
  w.equip(a, { unit: "RGM_79", kit: "machine_gun" });
  const at = (duration, fraction) =>
    actorLocalPose(
      data,
      {
        ...a,
        reloadSlot: a.slot,
        reloadStart: 10 - duration * fraction,
        reload: duration * (1 - fraction),
      },
      10,
    );
  assert.deepEqual(at(2, 0.5), at(4, 0.5));
  assert.notDeepEqual(at(4, 0.3).RightArm, at(4, 0.7).RightArm);
});
test("cannon emits finite animated-muzzle projectiles once per second", () => {
  const w = new World(data, false),
    a = w.add("a");
  w.equip(a, { unit: "RGM_79_G", kit: "cannon" });
  w.muzzle = (actor, slot) => muzzlePosition(data, actor, slot, w.time);
  w.input(a.id, { slot: 1, fire: true });
  const shots = [];
  for (let i = 0; i < 150; i++) {
    step(w, 1);
    for (const p of w.projectiles) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
      if (!shots.includes(p.t)) shots.push(p.t);
    }
  }
  assert.ok(shots.length >= 2);
  assert.ok(Math.abs(shots[1] - shots[0] - 1) < 0.04);
  const gun = data.roster.RGM_79_G.weapons.find(
    (w) => w.id === "EF_180mmCannon",
  );
  assert.equal(gun.damagePerShot, 7500);
  assert.ok(gun.projectile.tracer);
});
test("locked missiles steer toward a moving target after launch", () => {
  const w = new World(data, false),
    a = w.add("a", false, 1000, 1000),
    b = w.add("b", false, 1800, 1000);
  b.team = 1;
  w.equip(a, { unit: "RGM_79_G", kit: "missile_launcher" });
  a.angle = 0;
  w.input(a.id, { slot: 1, lock: b.id, aim: 0 });
  step(w,181);
  w.input(a.id, { slot: 1, fire: true, lock: b.id, aim: 0 });
  step(w, 22);
  const p = w.projectiles[0];
  assert.ok(p);
  assert.equal(p.target, b.id);
  assert.equal(p.speed, 720);
  w.input(a.id, { slot: 1 });
  b.y = 1300;
  const angle = p.angle;
  step(w, 5);
  assert.ok(p.angle > angle);
  step(w, 20);
  assert.equal(a.ammo[a.primarySlot], 0);
});
test("lock warning uses Duel audio without playing every frame", () => {
  const audio = new BattleAudio(data),
    played = [];
  audio.play = (s) => played.push(s.file);
  const a = { id: "a", team: 0, hp: 1 },
    b = { id: "b", team: 1, hp: 1, lock: "a" };
  audio.update([a, b], a, 0, true);
  audio.update([a, b], a, 0.1, true);
  assert.deepEqual(played, ["sounds/duel-Warning_1.ogg"]);
  b.lock = null;
  audio.update([a, b], a, 0.2, true);
  b.lock = "a";
  audio.update([a, b], a, 0.3, true);
  assert.equal(played.length, 1);
  audio.update([a, b], a, 4.1, true);
  assert.equal(played.length, 2);
});
test("expanded music playlists include packaged source files", () => {
  assert.equal(data.menuMusic.length, 6);
  assert.equal(data.music.length, 11);
  for (const track of [...data.menuMusic, ...data.music])
    assert.ok(
      fs.existsSync(new URL("../public/assets/" + track, import.meta.url)),
    );
});
