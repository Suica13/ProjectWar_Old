import {applyDamageProfile} from '../public/damage-profile.js';
import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {PARAMETER_KINDS,parameterFields,weaponParameters,applyWeaponParameters,canIntercept} from '../public/weapon-parameters.js';
import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
const source=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
function setup(unit='RGM_79_G'){const data=structuredClone(source),world=new World(data,false),a=world.add('a',false,1000,1000,unit);world.equip(a,{unit});a.angle=0;return {world,a,data,m:unitData(data,a)};}
function configure(w,kind,values={}){const entry={weapon:w,mountType:'handheld'};w.parameters={...weaponParameters(entry),kind,...values};applyWeaponParameters(entry);
 // Current editor writes typed damage, which takes precedence over legacy scalar fields.
 for(const [field,group]of [['damage','direct'],['explosionDamage','area'],['damage2','charged']])if(field in values){w.damageProfile??={};w.damageProfile[group]={components:{[w.type==='beam'?'beam':'shell']:values[field]},dp:w.damageProfile[group]?.dp??0};}
 applyDamageProfile(w);return w;}
const step=(w,n)=>{for(let i=0;i<n;i++)w.step(1/60);};
test('every listed family has a compact schema and no native payload / art fields',()=>{
 assert.ok(PARAMETER_KINDS.he_mg_auto&&PARAMETER_KINDS.he_mg_burst);
 for(const k of Object.keys(PARAMETER_KINDS)){const fields=parameterFields(k);assert.ok(fields.length>=11&&fields.length<=25,k);assert.equal(new Set(fields).size,fields.length);assert.ok(!fields.includes('nativePayload'));}
 assert.ok(parameterFields('charge_beam').includes('damage2'));assert.ok(!parameterFields('beam_rifle').includes('reload'));
 assert.ok(parameterFields('missile').includes('vulnerable'));assert.ok(parameterFields('mortar').includes('fallTime'));
});
test('magazine shots use exact editable speed/life/damage and deduct shooting EN',()=>{
 const{world,a,m}=setup(),slot=m.weapons.findIndex(w=>w.category==='machine_gun');const gun=configure(m.weapons[slot],'mg_auto',{damage:1234,speed:321,lifetime:4,spread:0,shotEN:7,hold:.4});a.ammo[slot]=20;const en=a.en;world.emit(a,slot);const p=world.projectiles[0];assert.equal(p.speed,321);assert.equal(p.life,4);assert.equal(a.en,en-7);assert.equal(gun.damageComponents.shell,1234);assert.equal(gun.shotHold,.4);
 a.en=0;world.emit(a,slot);assert.equal(world.projectiles.length,1);
});
test('burst interval/count fire one sequence per Q and semi has no queued extra rounds',()=>{
 const{world,a,m}=setup('RGM_79');const slot=m.weapons.findIndex(w=>/Vulcan/.test(w.id));configure(m.weapons[slot],'head_vulcan',{count:4,burstInterval:.2,interval:2,magazine:20,shotEN:0});a.secondarySlot=slot;a.ammo[slot]=20;
 const times=[],emit=world.emit.bind(world);world.emit=(...args)=>{times.push(world.time);return emit(...args);};world.input('a',{slot:a.slot,secondary:true});step(world,180);assert.equal(times.length,4);for(let i=1;i<4;i++)assert.ok(Math.abs(times[i]-times[i-1]-.2)<.02);
 configure(m.weapons[slot],'mg_semi');assert.equal(m.weapons[slot].volley,undefined);assert.equal(m.weapons[slot].burst.count,1);
});
test('charge stage two has independent damage, velocity, lifetime, scatter and heat',()=>{
 const{world,a,m}=setup('RX_77_2'),slot=m.weapons.findIndex(w=>w.chargeSeconds);configure(m.weapons[slot],'charge_beam',{damage:100,damage2:777,speed:200,speed2:550,lifetime:2,lifetime2:4,spread:0,spread2:0,heat:20,heat2:70,shotEN:0});a.attack={slot,chargeMultiplier:1.5};world.emit(a,slot);const p=world.projectiles[0];assert.equal(p.speed,550);assert.equal(p.life,4);assert.equal(a.weaponHeat[slot],70);
 const target=world.add('b',false,p.x+40,p.y,'RGM_79');target.team=1;const hits=[];world.damage=(b,o,w)=>hits.push(w.damageComponents.beam);step(world,10);assert.ok(hits.includes(777));
});
test('explosion damage is independent of direct projectile damage',()=>{
 const{world,a,m}=setup(),slot=m.weapons.findIndex(w=>w.category==='bazooka');configure(m.weapons[slot],'bazooka',{damage:50,explosionDamage:900,explosionRadius:150,speed:500,lifetime:.1,spread:0,shotEN:0});world.emit(a,slot);const p=world.projectiles[0],b=world.add('b',false,p.x+50,p.y+100,'RGM_79');b.team=1;const hits=[];world.damage=(b,o,w)=>hits.push(w.damageComponents.shell);step(world,10);assert.deepEqual(hits,[900]);
});
test('missiles use configurable interception classes and stop steering after tracking time',()=>{
 const{world,a,m}=setup(),slot=m.weapons.findIndex(w=>w.category==='missile');const gun=configure(m.weapons[slot],'missile',{turn:180,tracking:.1,vulnerable:['beam'],lifetime:4,shotEN:0});assert.ok(canIntercept(gun,{type:'beam'}));assert.ok(!canIntercept(gun,{type:'melee'}));assert.ok(!canIntercept(gun,{id:'Vulcan',type:'shell'}));
 const b=world.add('b',false,1600,1200,'RGM_79');b.team=1;a.attack={guidanceTarget:'b'};world.emit(a,slot);const p=world.projectiles[0];step(world,10);assert.equal(p.target,null);const angle=p.angle;b.y=500;step(world,10);assert.equal(p.angle,angle);
});
test('mine stays at deployment point and ignores airborne or boosting targets',()=>{
 const{world,a,m}=setup(),slot=m.weapons.findIndex(w=>w.category==='bazooka');configure(m.weapons[slot],'mine',{damage:0,explosionDamage:800,explosionRadius:150,fuse:90,lifetime:10,shotEN:0});world.emit(a,slot);const p=world.projectiles[0];assert.equal(p.x,a.x);assert.equal(p.y,a.y);assert.equal(p.speed,0);
 const b=world.add('b',false,a.x+70,a.y,'RGM_79');b.team=1;b.clientControlled=true;b.elevation=50;step(world,1);assert.ok(p.life>0);b.elevation=0;b.boosting=true;step(world,1);assert.ok(p.life>0);b.boosting=false;const hits=[];world.damage=(b,o,w)=>hits.push(w.damageComponents.shell);step(world,1);assert.ok(p.life<=0);assert.deepEqual(hits,[800]);
});
test('compiled parameter settings beat legacy template and editor overrides',()=>{
 const a=readArmory(),e=a.weapons.EF_100mmMG;e.weapon.parameters={...weaponParameters(e),damage:123,speed:456,lifetime:3};e.weapon.editorOverrides={'tuning.speed':999};e.weapon.damageProfile.direct.components={shell:123};const built=compileArmaments(source,a),w=unitData(built,'RGM_79_G').weapons.find(w=>w.id==='EF_100mmMG');assert.equal(w.tuning.speed,456);assert.equal(w.damagePerShot,123);assert.equal(w.tuning.lifetime,3);
});
test('mortar tuning keeps native firing sequence while applying range, fall time and blast',()=>{
 const{m}=setup('RX_75'),w=m.weapons.find(w=>w.mortar),schedule=structuredClone(w.mortar.schedule);
 configure(w,'mortar',{artilleryRange:4000,fallTime:5,explosionRadius:200,explosionDamage:1200,spread:2});
 assert.deepEqual(w.mortar.schedule,schedule);assert.equal(w.mortar.range,4000);assert.equal(w.mortar.delay,5);assert.equal(w.mortar.blastRadius,200);assert.equal(w.explosionDamage,1200);
});
test('shoulder gatling halves actual movement only while firing',()=>{
 function speed(firing){const{world,a,m}=setup();configure(m.weapons[a.slot],'shoulder_gatling',{interval:1});if(firing)a.lastShot[a.slot]=world.time;world.input('a',{slot:a.slot,x:1,aim:0});step(world,1);return a.x-1000;}
 assert.ok(Math.abs(speed(true)/speed(false)-.5)<1e-6);
});

test('explosion delivers configured typed damage and DP to runtime targets',()=>{
 const{world,a,m}=setup(),slot=m.weapons.findIndex(w=>w.category==='bazooka');const w=configure(m.weapons[slot],'bazooka',{damage:50,explosionDamage:900,explosionRadius:150,speed:500,lifetime:.1,spread:0,shotEN:0});w.damageProfile={area:{components:{shell:120,beam:340},dp:230}};applyDamageProfile(w);world.emit(a,slot);const p=world.projectiles[0],b=world.add('b',false,p.x+50,p.y+100,'RGM_79');b.team=1;const hits=[];world.damage=(b,o,w)=>hits.push({components:w.damageComponents,dp:w.nativePayload.DpDamage});step(world,10);assert.deepEqual(hits,[{components:{shell:120,beam:340},dp:230}]);
});
