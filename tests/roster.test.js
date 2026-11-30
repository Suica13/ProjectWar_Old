import test from "node:test";
import {readArmory,projectWarAttributes} from "../tools/build-armaments.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { unitData, UNIT_IDS } from "../public/catalog.js";
import {
  actorLocalPose,
  muzzlePosition,
  transform,
  visible,
} from "../public/skeleton.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, t) => {
  for (let i = 0; i < Math.ceil(t * 120); i++) w.step(1 / 120);
};
const portableTextures=new Set(Object.values(readArmory().weapons).filter(e=>e.sharedMelee||e.weapon.projectile?.tether).flatMap(e=>Object.keys(e.presentation.textures)));
const geometry=layers=>layers.filter(l=>!portableTextures.has(l.texture)&&!l.name.startsWith("Armory_")).map(({visibleWhen,...l})=>l).sort((a,b)=>a.name.localeCompare(b.name));

test("every source kit equips, renders valid poses and retains identity across respawn", () => {
  for (const id of UNIT_IDS)
    for (const kit of unitData(data, id).unit.weaponKits) {
      const w = new World(data, false),
        a = w.add("a");
      a.team = 1;
      w.equip(a, { unit: id, kit: kit.id });
      const model = unitData(data, a),
        slot = a.primarySlot;
      assert.equal(a.team, 1);
      assert.equal(a.hp, model.unit.stats.hp);
      assert.equal(w.actors.get(a.id), a);
      assert.equal(w.snapshot().actors.find((p) => p.id === a.id).kit, kit.id);
      assert.equal(a.kit, kit.id);
      for (const t of [0, 0.15, 0.4, 0.9]) {
        const pose = actorLocalPose(data, a, t);
        const muzzle = muzzlePosition(data, a, slot, t);
        assert.ok(Number.isFinite(muzzle.x) && Number.isFinite(muzzle.y));
        for (const layer of model.unit.layers.filter((l) => visible(l, a,model)))
          for (const value of Object.values(
            transform(model.unit, layer, a.angle, pose),
          ))
            assert.ok(Number.isFinite(value));
      }
      a.hp = 0;
      a.dead = 0.01;
      step(w, 0.03);
      assert.equal(w.actors.get(a.id), a);
      assert.equal(w.snapshot().actors.find((p) => p.id === a.id).kit, kit.id);
      assert.equal(w.snapshot().actors.find((p) => p.id === a.id).slot, slot);
      assert.equal(a.unitId, id);
      assert.equal(a.kit, kit.id);
      assert.equal(a.primarySlot, slot);
      assert.equal(a.hp, model.unit.stats.hp);
    }
});
test("mixed-model damage uses attacker bonuses and target defenses", () => {
  const w = new World(data, false),
    a = w.add("a"),
    b = w.add("b");
  w.equip(a, { unit: "MS_06F" });
  w.equip(b, { unit: "RGM_79_G" });
  const weapon = unitData(data, a).weapons[1],
    target = unitData(data, b).unit,
    source = unitData(data, a).unit;
  w.damage(b, a, weapon, 0);
  const damage = Math.round(
    Math.max(
      0,
      weapon.damagePerShot *
        (1 + source.attackBonuses.shooting / 100) *
        (1 - target.defenses.shell.percent / 100) -
        target.defenses.shell.flat,
    ),
  );
  assert.equal(b.hp, target.stats.hp - damage);
});
test("Dom chest beam emits eight spread pellets; models without fixed weapons cannot fire Q", () => {
  for (const id of ["MS_06F", "RGM_79_G", "MS_09"]) {
    const w = new World(data, false),
      a = w.add("a");
    w.equip(a, { unit: id });
    w.input(a.id, { secondary: true });
    step(w, 0.02);
    assert.equal(w.projectiles.length, id === "MS_09" ? 8 : 0);
    if (id === "MS_09")
      assert.equal(new Set(w.projectiles.map((p) => p.angle)).size, 8);
  }
});
test("ground GM missile launcher fires a three-round volley and skill deals damage with one activation", () => {
  const w = new World(data, false),
    a = w.add("a");
  w.equip(a, { unit: "RGM_79_G", kit: "missile_launcher" });
  const slot = a.primarySlot;
  w.input(a.id, { slot, fire: true });
  step(w, 0.02);
  w.input(a.id, { slot });
  step(w, 1.1);
  assert.ok(w.events.some(e=>e.type==="fire"&&e.slot===slot&&e.t>0.3));
  assert.equal(a.reload,0);
  assert.equal(a.primaryRemaining, 0);
  const b = w.add("b", true, a.x, a.y - 110);
  b.aiTimer = 100;
  a.secondarySlot=unitData(data,a).weapons.findIndex(w=>w.actionWeapon);w.input(a.id, { slot, secondary: true });
  step(w, 0.3);
  assert.ok(b.hp < data.unit.stats.hp);
  assert.equal(a.attack, null);
  assert.equal(a.boosting, false);
  assert.equal(a.overheated, true);
  step(w, 4);
  assert.equal(a.attack, null);
});
