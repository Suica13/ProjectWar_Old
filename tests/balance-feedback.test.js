import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World, lockAimPoint, wrap } from "../public/simulation.js";
import { muzzlePosition } from "../public/skeleton.js";
import { botInput } from "../public/ai.js";
import { unitData } from "../public/catalog.js";
import { Spectator } from "../public/spectator.js";
import { CombatEffects, effectDuration } from "../public/effects.js";
import { drawRoleBadge, ROLE_STYLES } from "../public/unit-badge.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);

test("all models use full source HP and double source shields; beam interval and DP changes", () => {
  for (const model of [data, ...Object.values(data.roster)].filter(m=>m.unit.balanceStatus!=="placeholder")) {
    const source = JSON.parse(
      fs.readFileSync(
        new URL(
          `../public/assets/units/${model.unit.id}/source-unit.json`,
          import.meta.url,
        ),
      ),
    );
    assert.equal(model.unit.stats.hp, model.unit.id==="RX_78_1"?50000:source.stats.hp);
    if (source.shield) assert.equal(model.unit.shield.hp, source.shield.hp * 2);
    for (const weapon of model.weapons) {
      if (/BeamSpray|BeamRifle|_BR$/i.test(weapon.id))
        assert.equal(weapon.tuning.interval, weapon.id==="EF_RX_77_2_BR"?1.25:0.75);
      for (const combo of weapon.combos || [])
        assert.equal(combo.dpDamage, weapon.nativePayload.DpDamage);
    }
  }
  assert.equal(data.weapons[1].nativePayload.DpDamage, 250 * 1.25);
  assert.equal(data.weapons[3].damagePerShot, 725 * 1.25);
  assert.equal(data.weapons[3].nativePayload.DpDamage, 30 * 1.5);
});

test("locked gun aims ahead from its muzzle and hits a laterally moving enemy", () => {
  const w = new World(data, false),
    a = w.add("a", false, 1000, 1000),
    b = w.add("b", false, 1600, 1000);
  b.team = 1;
  a.angle = 0;
  w.muzzle = (actor, slot) => muzzlePosition(data, actor, slot, w.time);
  w.input(b.id, { y: 1, aim: 0 });
  w.input(a.id, { lock: b.id, slot: 1, fire: true });
  for (let i = 0; i < 35; i++) w.step(1 / 60);
  const origin = w.muzzle(a, 1),
    lead = lockAimPoint(data, a, b, origin);
  assert.ok(lead.y > b.y);
  assert.ok(
    Math.abs(wrap(a.angle - Math.atan2(lead.y - origin.y, lead.x - origin.x))) <
      0.04,
  );
  for (let i = 0; i < 55; i++) w.step(1 / 60);
  assert.ok(b.hp < data.unit.stats.hp);
  assert.equal(lockAimPoint(data, { ...a, slot: 0 }, b), b);
});

test("stagger and down emit native attached feedback and sound once", () => {
  const w = new World(data, false),
    a = w.add("target");
  const weapon = {
    type: "melee",
    damageComponents: {},
    damagePerShot: 0,
    nativePayload: { DpDamage: 900 },
  };
  w.damage(a, null, weapon, 0);
  assert.equal(a.stun, "daze");
  w.damage(a, null, weapon, 0);
  assert.equal(a.stun, "down");
  w.damage(a, null, weapon, 0);
  const events = w.events.filter((e) => e.type === "stun");
  assert.deepEqual(
    events.map((e) => e.effect),
    ["Daze_1", "Stagger_1"],
  );
  const images = {},
    calls = [],
    positions = [];
  for (const e of Object.values(data.effects))
    images["effects/" + e.texture] = { width: e.frames * 64, height: 64 };
  const ctx = {
    globalAlpha: 1,
    save() {},
    restore() {},
    translate(x, y) {
      positions.push([x, y]);
    },
    rotate() {},
    scale() {},
    drawImage() {},
  };
  const fx = new CombatEffects(data, images, {
    play(s) {
      calls.push(s.file);
    },
  });
  a.x += 100;
  fx.ingest(events, 0, a, true);
  fx.draw(ctx, [a], 0.01, a, true);
  fx.ingest(events, 0.02, a, true);
  fx.draw(ctx, [a], 0.02, a, true);
  assert.deepEqual(calls, ["sounds/Daze_1.ogg", "sounds/Stagger_1.ogg"]);
  assert.ok(positions.every(([x, y]) => x === a.x && y === a.y));
});

test("melee active window hits touching enemies all around and wider sides once", () => {
  for (const [distance, angle] of [
    [65, Math.PI],
    [65, -Math.PI / 2],
    [140, 1.5],
  ]) {
    const w = new World(data, false),
      a = w.add("a", false, 1000, 1000);
    const b = w.add(
      "b",
      false,
      1000 + Math.cos(angle) * distance,
      1000 + Math.sin(angle) * distance,
    );
    b.team = 1;
    a.angle = 0;
    a.slot = 0;
    w.input(a.id, { slot: 0, aim: 0, fire: true });
    w.step(1 / 60);
    a.attack.hitStart = 0;
    a.attack.hitEnd = 0.5;
    a.attack.lungeSpeed = 0;
    w.input(a.id, { slot: 0, aim: 0 });
    w.step(1 / 60);
    assert.ok(b.hp < data.unit.stats.hp, `${distance} @ ${angle}`);
    const hp = b.hp;
    w.step(1 / 60);
    assert.equal(b.hp, hp);
  }
});

test("AI personalities vary; depleted EN pursues melee, dodge is probabilistic and delayed", () => {
  const personalities = new Set();
  let dodges = 0;
  for (let i = 0; i < 100; i++) {
    const w = new World(data, false),
      a = w.add(`ai-${i}`, true, 1000, 1000),
      b = w.add("enemy", false, 1800, 1000);
    b.team = 1 - a.team;
    const model = unitData(data, a);
    botInput(w, a, model);
    personalities.add(a.aiStyle.personality);
    a.en = 0;
    const empty = botInput(w, a, model);
    assert.equal(empty.slot, 0);
    assert.ok(empty.x > 0.9);
    a.en = model.unit.stats.en;
    w.projectiles = [
      {
        id: 1,
        owner: b.id,
        x: 1300,
        y: 1000,
        angle: Math.PI,
        speed: 900,
        life: 2,
      },
    ];
    botInput(w, a, model);
    assert.equal(a.aiDodgeUntil, undefined);
    w.time = 0.3;
    botInput(w, a, model);
    if (a.aiDodgeUntil) dodges++;
    const decision = a.aiDodgeDecisions[1].accepted;
    for (let k = 0; k < 10; k++) botInput(w, a, model);
    assert.equal(a.aiDodgeDecisions[1].accepted, decision);
  }
  assert.equal(personalities.size, 3);
  assert.ok(dodges >= 5 && dodges <= 40, `dodges=${dodges}`);
});

test("spectator holds through static and black hold, cycles live allies, resets on revival", () => {
  const w = new World(data, false),
    a = w.add("self"),
    b = w.add("ally1"),
    c = w.add("ally2");
  a.hp = 0;
  a.clipStart = 10;
  a.exploded = true;
  b.x = 2000;
  c.x = 2500;
  const s = new Spectator(),
    actors = [a, b, c];
  const end =
    10 +
    data.presentation.deathDelay +
    data.presentation.deathTransition.duration +
    data.presentation.deathTransition.hold;
  assert.equal(s.view(data, a, actors, end - 0.01, true).x, a.x);
  assert.equal(s.view(data, a, actors, end + 0.01).x, b.x);
  assert.equal(s.view(data, a, actors, end + 0.02, true).x, c.x);
  c.hp = 0;
  assert.equal(s.view(data, a, actors, end + 0.03).x, b.x);
  a.hp = 1;
  assert.equal(s.view(data, a, actors, end + 0.04).x, a.x);
  assert.equal(s.target, null);
});

test("head badges preserve Greed role glyphs and colors without category words", () => {
  const calls = [],
    ctx = {
      save() {},
      restore() {},
      fillRect() {},
      strokeRect() {},
      translate() {},
      rotate() {},
      fillText(glyph) {
        calls.push([glyph, this.fillStyle]);
      },
    };
  for (const role of Object.keys(ROLE_STYLES)) drawRoleBadge(ctx, role, 0, 0);
  assert.deepEqual(
    calls,
    Object.values(ROLE_STYLES).map(([glyph, color]) => [glyph, color]),
  );
  assert.equal(ROLE_STYLES.raid[0], "✊︎");
  assert.equal(ROLE_STYLES.general[1], "#76baff");
});
