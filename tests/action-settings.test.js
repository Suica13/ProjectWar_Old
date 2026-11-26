import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { World } from "../public/simulation.js";
import { visible } from "../public/skeleton.js";
import { unitData, UNIT_IDS } from "../public/catalog.js";
const data = JSON.parse(
  fs.readFileSync(new URL("../public/assets/rgm79.json", import.meta.url)),
);
const step = (w, n) => {
  for (let i = 0; i < n; i++) w.step(1 / 60);
};
test("beam spray and rifles generate thirty percent heat on emission", () => {
  for (const id of UNIT_IDS) {
    const model = unitData(data, id);
    for (const weapon of model.weapons)
      if (/BeamSpray|BeamRifle/i.test(weapon.id))
        assert.equal(weapon.heat.perShot, 30);
  }
  const w = new World(data, false),
    a = w.add("a");
  w.emit(a, 1);
  assert.equal(a.weaponHeat[1], 30);
});
test("tackle forces forward boost for one second and then overheats", () => {
  const w = new World(data, false),
    a = w.add("a");
  a.angle = 0;
  a.elevation = 0;
  const x = a.x,
    y = a.y;
  w.input(a.id, { skill: true, aim: 0 });
  step(w, 1);
  assert.ok(a.attack?.skill);
  w.input(a.id, { x: -1, y: 1, aim: Math.PI });
  step(w, 40);
  assert.ok(a.x - x > 100);
  assert.equal(a.boosting, true);
  assert.equal(a.y, y);
  assert.equal(a.angle, 0);
  step(w, 81);
  assert.equal(a.attack, null);
  assert.equal(a.overheated, true);
  step(w, 10);
  assert.ok(a.y > y);
});
test("landing event occurs once after air drop and once after boost settles", () => {
  const w = new World(data, false),
    a = w.add("a");
  const seen = new Set();
  const tick = (n) => {
    for (let i = 0; i < n; i++) {
      w.step(1 / 60);
      for (const e of w.events) if (e.type === "landing") seen.add(e.id);
    }
  };
  tick(60);
  assert.equal(a.elevation, 0);
  assert.equal(seen.size, 1);
  w.input(a.id, { x: 1, boost: true });
  tick(30);
  assert.equal(a.elevation, 8);
  w.input(a.id, {});
  tick(60);
  assert.equal(a.elevation, 0);
  assert.equal(seen.size, 2);
});
test("Zaku uses authored attack axe layer and restores idle axe afterwards", () => {
  const model = unitData(data, "MS_06F"),
    w = new World(data, false),
    a = w.add("a");
  w.equip(a, { unit: "MS_06F" });
  a.slot = 0;
  const idle = model.unit.layers.find((l) => l.name === "ZN_HeatHawk_A"),
    attack = model.unit.layers.find((l) => l.name === "ZN_HeatHawk_A_Step2");
  assert.equal(visible(idle, a, model), true);
  a.attack = { slot: 0 };
  assert.equal(visible(idle, a, model), false);
  assert.equal(visible(attack, a, model), true);
  a.attack = null;
  assert.equal(visible(attack, a, model), false);
});

test("tackle maintains boost without holding Shift and drains the full capacity on completion", () => {
 for (const id of ['RGM_79','MS_09']) {
  const w=new World(data,false),a=w.add('a',false,500,1600,id);a.angle=0;
  w.input(a.id,{skill:true,aim:0});step(w,1);
  assert.equal(a.attack.duration,1);assert.equal(a.boosting,true);
  const start=a.x;
  step(w,58);assert.ok(a.attack?.skill);assert.equal(a.boosting,true);assert.ok(a.x-start>100);
  const capacity=unitData(data,a).unit.boostCapacity;
  while(a.attack)w.step(1/60);
  assert.equal(a.heat,capacity);assert.equal(a.overheated,true);assert.equal(a.boosting,false);
  assert.equal(a.moveVX,0);assert.equal(a.moveVY,0);
  w.input(a.id,{skill:false});w.input(a.id,{skill:true});step(w,1);assert.equal(a.attack,null);
 }
});
test("charging grants 500 flat DP resistance only, and interruption also exhausts boost",()=>{
 const w=new World(data,false),a=w.add('a'),b=w.add('b',false,100,100);a.angle=0;
 const weapon={...data.weapons[1],damageComponents:{beam:100},nativePayload:{DpDamage:1000}};
 w.input(a.id,{skill:true,aim:0});step(w,1);
 const hp=a.hp;w.damage(a,b,weapon,0);
 assert.equal(a.dp,385);assert.equal(a.stun,null);assert.ok(a.hp<hp);
 const plain=w.add('plain',false,100,200);w.damage(plain,b,weapon,0);
 assert.equal(plain.dp,885);assert.equal(hp-a.hp,data.unit.stats.hp-plain.hp);
 w.damage(a,b,{...weapon,nativePayload:{DpDamage:3000}},0);
 assert.equal(a.stun,'down');assert.equal(a.attack,null);assert.equal(a.heat,115);assert.equal(a.overheated,true);
});
test("one-second tackle stops after one body contact",()=>{
 const w=new World(data,false),a=w.add('a',false,500,1600),b=w.add('b',false,600,1600);a.angle=0;b.team=1;b.hp=100000;
 w.input(a.id,{skill:true,aim:0});const hits=new Set();
 for(let i=0;i<118;i++){b.x=a.x+70;b.y=a.y;w.step(1/60);for(const e of w.events)if(e.type==='hit'&&e.target===b.id)hits.add(e.id)}
 assert.equal(hits.size,1);
});
test("DP small stun and knockdown each retain 0.25 seconds over their source duration",()=>{
 for(const [dp,kind,extra,base] of [[1000,'daze',.25,'dazeDuration'],[2000,'down',.25,'staggerDuration']]){
  const w=new World(data,false),a=w.add('a'),b=w.add('b');b.team=1;
  const weapon={...data.weapons[1],damageComponents:{beam:0},nativePayload:{DpDamage:dp}};
  w.damage(b,a,weapon,0);
  assert.equal(b.stun,kind);
  const duration=(data.unit.duel?.[base]??(kind==='down'?2:1))+extra;
  assert.equal(b.stunUntil-w.time,duration);
  step(w,Math.floor(duration*60)-1);assert.equal(b.stun,kind);
  step(w,3);assert.equal(b.stun,null);
 }
});

test("all MS use 0.1 second cooldown for release, overheat and tackle completion",()=>{
 for(const id of UNIT_IDS){
  const w=new World(data,false),a=w.add('cooldown',false,500,1600,id);a.angle=0;
  w.input(a.id,{x:1,boost:true,aim:0});w.step(1/60);
  w.input(a.id,{x:1,aim:0});w.step(1/60);assert.equal(a.boostCooldown,.1,id);
  for(let i=0;i<7;i++)w.step(1/60);
  w.input(a.id,{x:1,boost:true,aim:0});w.step(1/60);assert.equal(a.boosting,true,id);
  a.heat=unitData(data,a).unit.boostCapacity;w.step(1/60);assert.equal(a.boostCooldown,.1,id);assert.equal(a.overheated,true,id);
  w.finishTackle(a);assert.equal(a.boostCooldown,.1,id);
 }
});
