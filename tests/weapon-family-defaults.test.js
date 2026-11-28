import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
import {movementVelocity} from '../public/simulation.js';
const source=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),armory=readArmory(),built=compileArmaments(source,armory);
test('all models use recorded native movement values in simulation',()=>{
 const models=[built,...Object.values(built.roster)];assert.equal(models.length,64);
 for(const m of models){const n=armory.units[m.unit.id].nativeMobilitySource,d=m.unit.mobility;
 assert.equal(d.moveSpeed,n.baseMoveSpeed);assert.equal(d.boostSpeed,n.boostMoveSpeed);assert.equal(d.moveRotateSpeed,n.baseTurnSpeed*180/Math.PI);
 assert.equal(movementVelocity(m.unit,{angle:0,boosting:false,shield:0},{x:1,y:0}).x,n.baseMoveSpeed*240);
 assert.equal(movementVelocity(m.unit,{angle:0,boosting:true,boostAge:2,shield:0},{x:1,y:0}).x,n.boostMoveSpeed*240);
 assert.ok(Number.isFinite(movementVelocity(m.unit,{angle:0,boosting:true,boostAge:.05,shield:1},{x:1,y:0}).x));}
});
test('old and imported weapons share tuned family visuals without losing native damage',()=>{
 const baseline=built.weapons,mg=baseline.find(w=>w.id==='EF_90mmMG'),rocket=baseline.find(w=>w.id==='EF_HypeBazooka');
 let checked=0;
 for(const m of [built,...Object.values(built.roster)])for(const w of m.weapons){
 if(w.disabled||!w.projectile||w.type==='melee'||w.projectile.tether)continue;
 if(w.category==='machine_gun'){assert.equal(w.projectile.alpha,1);assert.equal(w.projectile.trail.opaque,true);assert.equal(w.projectile.trail.kind,mg.projectile.trail.kind);assert.equal(w.fireMode,/ArmGL/.test(w.id)?'burst':/ChestMG/.test(w.id)?'semi':'auto');}
 if(w.category==='bazooka'&&w.type!=='beam'){assert.deepEqual(w.projectile.trail,rocket.projectile.trail);assert.equal(w.tuning.interval,1);}
 if(w.category==='missile'){assert.equal(w.projectile.trail.kind,'smoke');assert.ok(w.projectile.homingTurnRate>0);assert.ok(w.lockSeconds>0);}
 if(w.category==='cannon'&&w.type!=='beam'){assert.match(w.projectile.texture,/Cannon_1.png$/);assert.equal(w.projectile.trail.kind,'shell');}
 if(w.type==='beam'){assert.equal(w.projectile.trail.kind,'beam');assert.equal(w.energyMode,'heat');assert.equal(w.heat.recovery,7.5);assert.equal(w.projectile.trail.color,/Yellow/.test(w.projectile.texture)?'#ffe16b':'#ff78c7');}
 for(const fx of [...(w.muzzleEffects||[]),w.hitEffect,w.chargeEffect,w.chargeFullEffect].filter(Boolean))assert.ok(built.effects[fx],m.unit.id+'/'+w.id+'/'+fx);
 checked++;
 }
 assert.ok(checked>200);
});
test('same charged rifle on imported units shares charge presentation; explicit overrides win',()=>{
 const c=structuredClone(armory),key='EF_RX_77_2_BR@RX_77_3';
 assert.ok(c.weapons[key]);c.weapons[key].weapon.editorOverrides={'tuning.interval':2.25};
 const data=compileArmaments(source,c),w=data.roster.RX_77_3.weapons.find(w=>w.id==='EF_RX_77_2_BR');
 assert.equal(w.chargeSeconds,2);assert.equal(w.fireMode,'charge');assert.equal(w.chargeFullEffect,'Beam_Charge_4_Pink');assert.equal(w.tuning.interval,2.25);
});
