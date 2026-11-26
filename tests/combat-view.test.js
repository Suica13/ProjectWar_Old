import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { boundedViewAim, MIN_ZOOM } from "../public/combat-view.js";
import { World } from "../public/simulation.js";
import { unitData } from "../public/catalog.js";
import { visible, actorLocalPose } from "../public/skeleton.js";
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('furthest-view aim reaches every edge at all zooms and camera offsets',()=>{
 for(const zoom of [MIN_ZOOM,.5,1.25]) for(const pan of [{x:0,y:0},{x:600,y:-400}])
 for(const x of [0,960,1920]) for(const y of [0,640,1080]) {
  const p=boundedViewAim((x-960)/zoom+pan.x,(y-640)/zoom+pan.y,pan);
  assert.ok(Math.abs(960+(p.x-pan.x)*zoom-x)<1e-8);
  assert.ok(Math.abs(640+(p.y-pan.y)*zoom-y)<1e-8);
 }
 const p=boundedViewAim(1e6,-1e6,{x:400,y:200});
 assert.equal(p.x,400+960/MIN_ZOOM);assert.equal(p.y,200-640/MIN_ZOOM);
});

test('all regular MS use native A/F stages and complete the two stages without a queued third attack',()=>{
 for(const id of ['RGM_79','MS_06F','RGM_79_G','MS_09','MS_14A']){
  const world=new World(data,false),a=world.add('a');world.equip(a,{unit:id});a.slot=0;
  const m=unitData(data,a), weapon=m.weapons[0];
  assert.ok(weapon.id.endsWith('_AF'));
  assert.deepEqual(weapon.combos.map(c=>c.clip),['Common_Melee_A','Common_Melee_F']);
  for(const c of weapon.combos)assert.ok(m.animations[c.clip]&&data.effects[c.swingEffects[0]]);
  world.input(a.id,{slot:0,fire:true});
  const stages=new Set(),starts=new Set();
  for(let i=0;i<360;i++){world.step(1/60);if(a.attack){stages.add(a.attack.comboIndex);starts.add(a.clipStart);if(a.attack.comboIndex===1)world.input(a.id,{slot:0});const pose=actorLocalPose(data,a,world.time);assert.ok(Number.isFinite(pose.RightArm.dir));}}
  assert.deepEqual([...stages],[0,1],id);assert.equal(starts.size,2,id);assert.equal(a.attack,null);
 }
 assert.deepEqual(data.roster.RX_78_1.weapons[0].combos.map(c=>c.clip),['Common_Melee_A_Fast','Common_Melee_F_Fast']);
});
test('Zaku F stage selects the original flipped axe without duplicate layers',()=>{
 const m=data.roster.MS_06F,a={unitId:'MS_06F',kit:'machine_gun',slot:0,attack:{slot:0,comboIndex:1}};
 const shown=m.unit.layers.filter(l=>l.texture==='ZN_HeatHawk.png'&&visible(l,a,m));
 assert.equal(shown.length,1);assert.equal(shown[0].name,'ZN_HeatHawk_AF_F');assert.equal(shown[0].scaleX,-1);assert.equal(shown[0].rotation,0);
});
