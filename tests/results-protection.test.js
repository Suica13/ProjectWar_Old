import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World, movementVelocity } from "../public/simulation.js";
import { CombatEffects } from "../public/effects.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, n) => {
  for (let i = 0; i < n; i++) w.step(1 / 60);
};
test("time and strength endings freeze combat, present for three seconds and authorize only host return", () => {
  for (const reason of ["time", "strength", "draw"]) {
    const w = new World(data, false);
    const a = w.add("a");
    w.match.gauge =
      reason === "draw"
        ? [2000, 2000]
        : [3000, reason === "strength" ? 0 : 1000];
    if (reason !== "strength") w.match.remaining = 0.001;
    step(w, 1);
    assert.ok(w.match.ended);
    assert.equal(w.match.winner, reason === "draw" ? null : 0);
    const time = w.time,
      hp = a.hp;
    step(w, 179);
    assert.equal(w.requestReturn(true), false);
    step(w, 2);
    assert.equal(w.requestReturn(false), false);
    assert.equal(w.requestReturn(true), true);
    assert.equal(w.time, time);
    assert.equal(a.hp, hp);
    assert.ok(w.match.returnRemaining > 29);
    step(w, 1800);
    assert.equal(w.match.returnRemaining, 0);
  }
});
test("deployment blocks damage and DP for three seconds, main fire and secondary fire cancel protection", () => {
  for (const action of ["wait", "fire", "secondary"]) {
    const w = new World(data, false, data.battleMap),
      a = w.add("a");
    w.awaitDeployment(a);
    w.deploy(a.id, { unit: "RGM_79" });
    const hp = a.hp,
      shield = a.shield;
    w.damage(a, null, data.weapons[1], 0);
    assert.equal(a.hp, hp);
    assert.equal(a.dp, 0);
    assert.equal(a.shield, shield);
    if (action === "wait") step(w, 181);
    else {
      w.input(a.id, { [action]: true });
      step(w, 1);
      assert.equal(a.spawnProtectedUntil, 0);
    }
    w.damage(a, null, data.weapons[1], 0);
    assert.ok(a.hp < hp);
  }
});
test("guard retains 65 percent walking speed without slowing boost", () => {
  const actor = { angle: 0, boosting: false },
    input = { x: 1, y: 0 };
  const normal = movementVelocity(data.unit, actor, input).x;
  assert.ok(
    Math.abs(
      movementVelocity(data.unit, { ...actor, guarding: true }, input).x -
        normal * 0.65,
    ) < 1e-8,
  );
  assert.equal(
    movementVelocity(
      data.unit,
      { ...actor, boosting: true, guarding: true },
      input,
    ).x,
    movementVelocity(data.unit, { ...actor, boosting: true }, input).x,
  );
});
test("kills award 250 points once and play the personal Duel cue once per event", () => {
  const w = new World(data, false),
    a = w.add("a"),
    b = w.add("b");
  b.team = 1 - a.team;
  b.hp = 1;
  w.damage(b, a, data.weapons[1], 0);
  w.damage(b, a, data.weapons[1], 0);
  assert.equal(a.kills, 1);
  assert.equal(a.score, 250);
  const events = w.events.filter((e) => e.type === "kill");
  assert.equal(events.length, 1);
  const played = [],
    fx = new CombatEffects(data, {}, { play: (s) => played.push(s.file) });
  fx.ingest(events, w.time, a, true);
  fx.ingest(events, w.time, a, true);
  assert.deepEqual(played, ["sounds/duel-KilledInfo_1.ogg"]);
  const remote = new CombatEffects(
    data,
    {},
    { play: (s) => played.push(s.file) },
  );
  remote.ingest(events, w.time, b, true);
  assert.equal(played.length, 1);
});
