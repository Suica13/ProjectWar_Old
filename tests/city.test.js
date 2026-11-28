import {readArmory} from '../tools/build-armaments.mjs';
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { UNIT_IDS, unitData } from "../public/catalog.js";
import {
  teamSpawn,
  circleHitsMap,
  mapRayHit,
  resolveMapCollision,
} from "../public/battle-map.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, n) => {
  for (let i = 0; i < n; i++) w.step(1 / 60);
};
test("six units and native melee and skill damage", () => {
  assert.ok(UNIT_IDS.includes("RX_78_1") && UNIT_IDS.includes("MS_14A"));
  const defs = JSON.parse(
    fs.readFileSync(new URL("./fixtures/greed-weapons.json", import.meta.url)),
  );
  for (const id of UNIT_IDS.filter(id=>unitData(data,id).unit.balanceStatus!=="placeholder")) {
    const model = unitData(data, id),
      weapon = model.weapons[0],
      ref = model.unit.weapons[weapon.id],
      native = { nativePayload: Object.values(readArmory().weapons).find(e=>e.weapon.id===weapon.id&&e.weapon.type==='melee').weapon.nativePayload };
    assert.equal(weapon.damagePerShot, Object.values(native.nativePayload).length && ['BeamDamage','ShellDamage','CqbDamage','CqbBeamDamage','CqbShellDamage','BeamAPDamage','ShellAPDamage','CqbAPDamage'].reduce((n,k)=>n+(native.nativePayload[k]||0),0), id);
    for (const [type, damage] of Object.entries(weapon.damageComponents))
      assert.equal(weapon.damageComponents[type], native.nativePayload[{beam:"BeamDamage",shell:"ShellDamage",melee:"CqbDamage",meleeBeam:"CqbBeamDamage",meleeShell:"CqbShellDamage",beamAP:"BeamAPDamage",shellAP:"ShellAPDamage",meleeAP:"CqbAPDamage"}[type]], id + type);
    for (const skill of model.skills) {
      const ref = model.unit.weapons[skill.id],
        native = {nativePayload:Object.values(readArmory().weapons).find(e=>e.weapon.id===skill.id).weapon.nativePayload};
      assert.equal(skill.damagePerShot, ['BeamDamage','ShellDamage','CqbDamage','CqbBeamDamage','CqbShellDamage','BeamAPDamage','ShellAPDamage','CqbAPDamage'].reduce((n,k)=>n+(native.nativePayload[k]||0),0));
    }
  }
});
test("city imports original terrain, buildings, opposing spawn positions and clear respawn space", () => {
  const map = data.battleMap;
  assert.equal(map.id, "PVP_HK_01");
  assert.equal(map.layers[0].tiles.length, 120 * 149);
  assert.equal(map.obstacles.length, 42);
  assert.equal(map.sprites.length, 50);
  assert.ok(map.spawns[0].y < 2000 && map.spawns[1].y > 4800);
  for (let team = 0; team < 2; team++)
    for (let i = 0; i < 10; i++) {
      const p = teamSpawn(map, team, i);
      assert.ok(!circleHitsMap(map, p.x, p.y, 40));
    }
  const w = new World(data, false, map),
    p = teamSpawn(map, 1, 0),
    a = w.add("b", false, p.x, p.y, "MS_14A");
  a.team = 1;
  a.hp = 0;
  a.dead = 0.01;
  step(w, 1);
  assert.equal(a.unitId, "MS_14A");
  assert.equal(a.team, 1);
  assert.equal(a.spawnY, p.y);
  assert.ok(!circleHitsMap(map, a.x, a.y, 31));
});
test("city geometry prevents walking and projectiles through buildings", () => {
  const map = {
    width: 3200,
    height: 3200,
    spawns: [
      { x: 500, y: 500 },
      { x: 2500, y: 2500 },
    ],
    obstacles: [{ x: 1600, y: 1600, width: 100, height: 300, angle: 0 }],
  };
  const a = { x: 1550, y: 1600 };
  resolveMapCollision(map, a);
  assert.ok(a.x <= 1518);
  assert.equal(mapRayHit(map, 1400, 1600, 1800, 1600), 0.375);
  const w = new World(data, false, map),
    shooter = w.add("s", false, 1400, 1600),
    victim = w.add("v", false, 1800, 1600);
  victim.team = 1;
  const hp = victim.hp;
  shooter.angle = 0;
  w.emit(shooter, 1);
  step(w, 30);
  assert.equal(victim.hp, hp);
  assert.equal(w.projectiles.length, 0);
  w.input(shooter.id, { x: 1, aim: 0 });
  step(w, 120);
  assert.ok(shooter.x <= 1518.01);
});
