import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory} from '../tools/build-armaments.mjs';import {resolveWeaponTemplates} from '../public/weapon-templates.js';
import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';
import {referenceWeaponKey} from '../public/import-weapon-reference.js';
const a=resolveWeaponTemplates(readArmory()),data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('same imported identities share canonical definitions and preserve level two',()=>{
 assert.equal(Object.keys(a.weapons).filter(k=>k.includes('@')).length,0);
 assert.equal(a.aliases?.['EF_100mmMG@RX_79_G_Ez8']??JSON.parse(fs.readFileSync('data/armaments/aliases.json'))['EF_100mmMG@RX_79_G_Ez8'],'EF_100mmMG_Lv2');
 const m=data.roster.RX_79_G_Ez8,w=m.weapons.find(w=>w.id==='EF_100mmMG_Lv2'),r=a.weapons.EF_100mmMG_Lv2.weapon;
 assert.equal(w.damagePerShot,r.damagePerShot);assert.equal(w.tuning.magazine,r.tuning.magazine);assert.equal(w.infiniteAmmo,false);assert.equal(w.parameters.kind,'mg_auto');
});
test('new CE and UC ranged weapons match reference balance but retain native projectile art',()=>{
 let count=0;for(const e of Object.values(a.weapons)){const w=e.weapon;if(!a.weapons[w.balanceReference])continue;const ref=a.weapons[w.balanceReference].weapon;count++;assert.equal(w.damagePerShot,ref.damagePerShot,e.id);assert.equal(w.nativePayload.DpDamage,ref.nativePayload.DpDamage,e.id);assert.equal(w.energyMode,ref.energyMode,e.id);if(w.energyMode==='magazine')assert.ok(w.tuning.magazine>0||/Vulcan/.test(w.id),e.id);}
 assert.ok(count>=100);
 assert.match(a.weapons.OMNI_GAT_X105_BR.weapon.projectile.texture,/Green/);
 assert.equal(referenceWeaponKey({id:'ZN_EMS_05M_TMS_L',category:'other',type:'shell'}),'EF_GroundTypeMissileLauncher');
 assert.equal(referenceWeaponKey({id:'OMNI_GAT_X102_BR_GL',category:'grenade_launcher',type:'shell'}),'Common_ArmGL');
});
test('imported tackle uses canonical action and kick effects, not beam saber swing',()=>{
 const ref=a.weapons.Common_Push_A.weapon;let count=0;
 for(const m of Object.values(data.roster))for(const w of [...m.weapons,...m.skills])if(/^Common_Push/.test(w.id)){count++;assert.equal(w.template,'action_tackle',m.unit.id);assert.equal(w.damagePerShot,ref.damagePerShot,m.unit.id);assert.equal(w.nativePayload.DpDamage,ref.nativePayload.DpDamage,m.unit.id);assert.deepEqual(w.attack,ref.attack,m.unit.id);assert.equal(w.actionWeapon,true);}
 assert.equal(count,0);
});
test('native melee keeps typed x2.5 damage, DP and original non-beam effects',()=>{
 const claw=a.weapons.Common_Cqb_BBB_EMS_05M.weapon,harpoon=a.weapons.EF_HarpoonGun_Cqb_B.weapon;
 assert.equal(claw.damagePerShot,7500);assert.equal(harpoon.damagePerShot,13750);assert.equal(claw.nativePayload.DpDamage,450);assert.equal(harpoon.nativePayload.DpDamage,750);
 assert.ok(claw.combos.every(c=>c.swingEffects.every(e=>e.includes('White'))));assert.equal(a.weapons.EF_BeamSaber_BF_B_Lv2.weapon.damagePerShot,16250);
});
test('CE machine gun emits finite ammunition and cannot fire past its magazine',()=>{
 const world=new World(data,false),actor=world.add('p',false,1500,1500,'ZGMF_1017'),m=unitData(data,actor),slot=m.weapons.findIndex(w=>w.id==='ZAFT_ZGMF_1017_MG');assert.ok(slot>=0);
 actor.slot=slot;actor.input.slot=slot;const capacity=m.weapons[slot].tuning.magazine;assert.ok(capacity>0);let shots=0;const emit=world.emit.bind(world);world.emit=(...args)=>{if(args[1]===slot)shots++;return emit(...args);};
 world.input(actor.id,{slot,fire:true,aim:0});for(let i=0;i<600;i++)world.step(1/60);
 assert.equal(shots,capacity);assert.equal(actor.ammo[slot],0);
});
