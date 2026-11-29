import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { actorLocalPose, visible } from "../public/skeleton.js";
import { unitData, UNIT_IDS } from "../public/catalog.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, n) => {
  for (let i = 0; i < n; i++) w.step(1 / 60);
};
test("beam rifle actual shot spacing is 0.75 seconds and beam cooling is halved", () => {
  const w = new World(data, false),
    a = w.add("a");
  w.equip(a, { unit: "RGM_79_G", kit: "beam_rifle" });
  assert.match(unitData(data, a).weapons[a.primarySlot].id, /BeamRifle/);
  w.input(a.id, { slot: 1, fire: true });
  const shots = [];
  for (let i = 0; i < 160; i++) {
    w.input(a.id,{slot:1,fire:i%46===0});
    w.step(1 / 60);
    if (
      a.lastShot[a.primarySlot] > 0 &&
      !shots.includes(a.lastShot[a.primarySlot])
    )
      shots.push(a.lastShot[a.primarySlot]);
  }
  assert.ok(shots.length >= 2);
  assert.ok(Math.abs(shots[1] - shots[0] - 0.75) < 0.04);
  for (const id of UNIT_IDS)
    for (const weapon of unitData(data, id).weapons)
      if (weapon.energyMode === "heat") {
        assert.equal(weapon.heat.recovery, 7.5);
        assert.equal(weapon.heat.overheatRecovery, 10);
      }
});
test("reload emits one start/end event and animates upper body without replacing walking legs", () => {
  for (const id of UNIT_IDS) {
    const w = new World(data, false),
      a = w.add("a");
    const model = unitData(data, id);
    const kit = Object.keys(model.kitSlots).find(
      (k) => model.weapons[model.kitSlots[k]].energyMode === "magazine",
    );
    if(!kit)continue;
    w.equip(a, { unit: id, kit });
    const slot=id === "RX_77_2" ? 3 : a.primarySlot;
    a.slot=slot;a.input.slot=slot;a.ammo[slot]--;
    w.input(a.id, { slot, reload: true, x: 1 });
    step(w, 7);
    assert.ok(a.reload > 0);
    assert.equal(w.events.filter((e) => e.type === "reloadStart").length, 1);
    const pose = actorLocalPose(data, a, w.time),
      base = actorLocalPose(data, { ...a, reload: 0 }, w.time);
    assert.notDeepEqual(pose.RightArm, base.RightArm, id);
    for (const bone of [
      "Pelvis",
      "LeftLeg",
      "RightLeg",
      "LeftFoot",
      "RightFoot",
    ])
      for (const field of ["x", "y", "dir", "height"])
        assert.equal(
          pose[bone]?.[field] || 0,
          base[bone]?.[field] || 0,
          id + bone,
        );
    for (const fields of Object.values(pose))
      if (typeof fields === "object")
        for (const value of Object.values(fields))
          assert.ok(Number.isFinite(value));
    const ids = new Set();
    for (let i = 0; i < 300; i++) {
      w.step(1 / 60);
      for (const e of w.events) if (e.type === "reloadEnd") ids.add(e.id);
    }
    assert.equal(ids.size, 1);
    assert.equal(a.reload, 0);
  }
});

test("empty magazines wait for another press and charge reload EN once", () => {
  for (const hold of [true,false]) for (const kit of ["machine_gun", "bazooka"]) {
    const w = new World(data, false), a = w.add("a");
    w.equip(a, {unit:"RGM_79", kit});
    const slot=a.primarySlot, weapon=unitData(data,a).weapons[slot],energy=a.en;
    a.ammo[slot]=1;
    w.input(a.id,{slot,fire:true});
    for(let i=0;i<120&&a.ammo[slot];i++)w.step(1/60);
    assert.equal(a.ammo[slot],0);
    w.input(a.id,{slot,fire:hold});step(w,2);
    assert.equal(a.reload,0);
    w.input(a.id,{slot,fire:false});step(w,1);w.input(a.id,{slot,fire:true});step(w,1);
    assert.ok(a.reload>0);assert.equal(a.en,energy-weapon.reloadEnergy);
    const start=a.reloadStart;step(w,10);
    assert.equal(a.reloadStart,start);assert.equal(a.en,energy-weapon.reloadEnergy);
    w.input(a.id,{slot,fire:false});step(w,240);
    assert.equal(a.ammo[slot],weapon.tuning.magazine);
  }
});

test("empty-trigger reload respects EN and does not reload heat or infinite-ammo weapons",()=>{
 const w=new World(data,false),a=w.add('a');w.equip(a,{unit:'RGM_79',kit:'machine_gun'});
 a.ammo[a.primarySlot]=0;a.en=0;
 w.input(a.id,{slot:1,fire:true});step(w,2);
 assert.equal(a.reload,0);assert.equal(a.en,0);assert.ok(w.events.some(e=>e.type==='dryFire'));
 w.equip(a,{unit:'RGM_79',kit:'beam_spray'});a.weaponHeat[1]=100;a.weaponHeatLocked[1]=true;
 w.input(a.id,{slot:1,fire:true});step(w,2);assert.equal(a.reload,0);assert.equal(a.reloadPending,false);
});
