import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {unitData,mainSlots,secondarySlots} from '../public/catalog.js';import {pilotState,receivePilot} from '../public/pilot-sync.js';import {muzzlePosition,actorLocalPose,transform} from '../public/skeleton.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));const step=(w,n)=>{for(let i=0;i<n;i++)w.step(1/60);};
function setup(unit,kit){const w=new World(data,false),a=w.add('a',false,1200,1200,unit);w.equip(a,{unit,kit});return{w,a};}
test('shotgun emits eight divergent native pellets for one cartridge and one press',()=>{
 const{w,a}=setup('MS_08TX','kit_0'),m=unitData(data,a),slot=m.weapons.findIndex(w=>w.id==='ZN_Shotgun'),gun=m.weapons[slot];m.kitMainSlots[a.kit]=[0,slot];a.slot=a.input.slot=a.primarySlot=slot;assert.equal(gun.id,'ZN_Shotgun');const ammo=a.ammo[slot];
 w.input('a',{slot,fire:true});step(w,3);assert.equal(w.projectiles.length,8);assert.equal(a.ammo[slot],ammo-1);assert.equal(new Set(w.projectiles.map(p=>p.angle)).size,8);step(w,90);assert.equal(a.ammo[slot],ammo-1);
});
test('configured secondary slots cycle once, Q fires the selected weapon and preserves cooldown',()=>{
 const{w,a}=setup('RX_77_2','kit_2'),model=unitData(data,a);model.kitSecondarySlots[a.kit]=[2,3,5];a.secondarySlot=2;
 w.input('a',{slot:1,cycleSecondary:true});step(w,20);assert.equal(a.secondarySlot,3);
 w.input('a',{slot:1,secondary:true});step(w,1);const shots=w.projectiles.filter(p=>p.slot===3);assert.equal(shots.length,2);assert.equal(a.ammo[3],4);const ready=a.weaponReady[3];assert.ok(ready>w.time);
 w.input('a',{slot:1,cycleSecondary:true});step(w,1);assert.equal(a.secondarySlot,5);w.input('a',{slot:1});w.input('a',{slot:1,cycleSecondary:true});step(w,1);assert.equal(a.secondarySlot,2);w.input('a',{slot:1});w.input('a',{slot:1,cycleSecondary:true});step(w,1);assert.equal(a.secondarySlot,3);assert.equal(a.weaponReady[3],ready);
 w.input('a',{slot:1,secondary:true});step(w,1);assert.equal(a.ammo[3],4);
});
test('fixed-only machines use melee as primary and retain their native built-in weapons',()=>{
 const{a}=setup('MSM_03','standard'),model=unitData(data,a);assert.equal(a.primarySlot,0);assert.deepEqual(secondarySlots(model,a.kit).filter(s=>!model.weapons[s].actionWeapon).map(s=>model.weapons[s].id),['ZN_MSM_03_ChestBeam','ZN_MSM_03_SMS']);
});
test('all four native transformations toggle once per press, preserve resources and render finite poses',()=>{
 for(const id of ['MS_06V','RX_75R','RTX_440','YMT_05']){
  const{w,a}=setup(id);const hp=a.hp-100,en=a.en-50;a.hp=hp;a.en=en;
  w.input('a',{slot:a.slot,transform:true});step(w,40);assert.equal(a.transformed,true,id);assert.equal(a.hp,hp);assert.equal(a.en,en);
  const model=unitData(data,a),pose=actorLocalPose(data,a,w.time);assert.ok(model.unit.materials.textures[model.unit.layers[0].texture]);for(const l of model.unit.layers)for(const v of Object.values(transform(model.unit,l,a.angle,pose)))assert.ok(Number.isFinite(v),id+'/'+l.name);
  for(const slot of secondarySlots(model,a.kit)){const p=muzzlePosition(data,a,slot,w.time);assert.ok(Number.isFinite(p.x)&&Number.isFinite(p.y),id+'/'+slot);}
  w.input('a',{slot:a.slot});w.input('a',{slot:a.slot,transform:true});step(w,1);assert.equal(a.transformed,false,id);
 }
});
test('pilot packets synchronize secondary selection and transformation without refilling magazines',()=>{
 const{w,a}=setup('RTX_440');a.transformed=true;const model=unitData(data,a);a.secondarySlot=secondarySlots(model,a.kit).at(-1);a.ammo[a.secondarySlot]=1;
 const packet={time:w.time,seq:1,deployedAt:a.deployedAt,state:pilotState(a),shots:[],events:[]};a.transformed=false;a.secondarySlot=2;assert.equal(receivePilot(w,a.id,packet),true);assert.equal(a.transformed,true);assert.equal(a.secondarySlot,packet.state.secondarySlot);assert.equal(a.ammo[a.secondarySlot],1);
});

test('Gouf retains its native sword while the heat rod and shield gun use Q',()=>{
 for(const id of ['MS_07B','MS_07B3']){const{w,a}=setup(id),m=unitData(data,a);assert.match(m.weapons[0].id,/HeatSword/);const nativeRod=m.weapons.findIndex(w=>w.id==='ZN_MS_07B_HeatRod');m.kitSecondarySlots[a.kit]=[nativeRod];
 const rod=secondarySlots(m,a.kit).find(s=>m.weapons[s].id==='ZN_MS_07B_HeatRod');assert.ok(rod>0);a.secondarySlot=rod;w.input(a.id,{slot:0,secondary:true});step(w,1);assert.equal(w.projectiles.length,0);step(w,31);assert.ok(w.projectiles.some(p=>p.slot===rod));
 }
});
