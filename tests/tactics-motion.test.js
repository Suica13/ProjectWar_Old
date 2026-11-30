import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { botInput } from "../public/ai.js";
import { unitData } from "../public/catalog.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, n) => {
  for (let i = 0; i < n; i++) w.step(1 / 60);
};
test("stagger preserves velocity and decelerates and ignores new movement, aim and attacks until recovery", () => {
  const w = new World(data, false),
    a = w.add("a", false, 1000, 1000);
  a.angle = 0;
  w.input(a.id, { x: 1, aim: 0, boost: true });
  step(w, 30);
  const vx = a.vx,
    x = a.x,
    angle = a.angle;
  w.damage(
    a,
    null,
    {
      ...data.weapons[2],
      damageComponents: { shell: 1 },
      nativePayload: { DpDamage: 900 },
    },
    0,
  );
  assert.equal(a.stun, "daze");
  assert.equal(a.boosting, false);
  assert.equal(a.vx, vx);
  w.input(a.id, { x: -1, y: 1, aim: 2, fire: true, skill: true });
  step(w, 12);
  assert.ok(a.x>x);assert.ok(a.vx>=0&&a.vx<vx);
  assert.equal(a.angle, angle);
  assert.equal(a.attack, null);
  step(w, 75);
  assert.equal(a.stun, null);
  w.input(a.id, { x: -1, aim: 0 });
  step(w, 30);
  assert.ok(a.vx < 0);
});
test("destroyed unit coasts through ten-second respawn wait and cannot receive input", () => {
  const w = new World(data, false, data.battleMap),
    a = w.add("a", false, 2600, 3000);
  a.vx = a.moveVX = 100;
  a.vy = a.moveVY = 0;
  a.hp = 1;
  w.damage(a, null, {...data.weapons[1],trueDamage:10}, 0);
  assert.equal(a.dead, 10);
  const x = a.x;
  w.input(a.id, { x: -1, fire: true });
  step(w, 12);
  assert.ok(a.x>x);assert.ok(a.vx>0&&a.vx<100);
  assert.ok(a.hp <= 0);
  assert.equal(a.input.fire, false);
  assert.equal(w.deploy(a.id, { unit: "RGM_79" }), false);
  step(w, Math.ceil((Math.max(...Object.values(a.unitReadyAt||{}))-w.time)*60)+1);
  assert.equal(a.dead, 0);
  assert.equal(w.deploy(a.id, { unit: "RGM_79" }), true);
  assert.equal(a.disabledMotion, null);
});
test("AI staggers actions, strafes near range edge, dodges incoming rounds and punishes close or stunned targets", () => {
  const w = new World(data, false),
    a = w.add("ai-one", true, 1000, 1000),
    b = w.add("target", false, 1800, 1000);
  b.team = 1 - a.team;
  const model = unitData(data, a),
    first = botInput(w, a, model);
  a.aiStyle.personality = "ranged";
  assert.ok(Math.abs(botInput(w, a, model).y) > 0.4);
  assert.equal(first.slot, a.primarySlot);
  const c = w.add("ai-two", true, 1000, 1000);
  c.team = a.team;
  botInput(w, c, model);
  assert.notDeepEqual(a.aiStyle, c.aiStyle);
  const sequences = [a, c].map((actor) =>
    Array.from({ length: 60 }, (_, i) => {
      w.time = i * 0.1;
      const v = botInput(w, actor, model);
      return [v.fire, v.secondary, v.y];
    }),
  );
  assert.notDeepEqual(sequences[0], sequences[1]);
  w.projectiles = [
    { owner: b.id, x: 1300, y: 1000, angle: Math.PI, speed: 900, life: 2 },
  ];
  a.aiStyle.dodgeChance = 1;
  a.aiStyle.reaction = 0;
  const dodge = botInput(w, a, model);
  assert.ok(Math.abs(dodge.y) > 0.9);
  assert.ok(dodge.boost);
  w.projectiles = [];
  b.x = 1280;
  b.stun = "daze";
  assert.equal(botInput(w, a, model).slot, 0);
  const close = w.add("ai-close", true, 1700, 1000);
  b.x = 1800;
  b.stun = null;
  assert.equal(botInput(w, close, model).slot, 0);
});
