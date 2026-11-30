import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {World} from '../public/simulation.js';import {unitData,loadoutCost,respawnSeconds,orderedInventory,inventoryNumber} from '../public/catalog.js';import {visible,actorLocalPose} from '../public/skeleton.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));const tick=(w,s)=>{for(let i=0;i<Math.ceil(s*60);i++)w.step(1/60)};
test('Guncannon normal and charged releases apply 50 and 90 heat with 1.25 second interval',()=>{
 for(const charged of [false,true]){const w=new World(data,false),a=w.add('a',false,1000,1000,'RX_77_2');a.attack={chargeMultiplier:charged?1.5:1};w.emit(a,1);assert.equal(a.weaponHeat[1],charged?90:50);assert.equal(unitData(data,a).weapons[1].tuning.interval,1.25);}
});
test('prototype kits select authored javelin or twin sabers and match held layers and stage poses',()=>{
 for(const kit of ['machine_gun','bazooka','beam_rifle']){const w=new World(data,false),a=w.add('a');w.equip(a,{unit:'RX_78_1',kit});a.slot=0;const d=unitData(data,a),weapon=d.weapons[0];assert.equal(weapon.id,kit==='beam_rifle'?'EF_BeamSaber_Double_AALDF':'EF_BeamJavelin_BF_B');assert.equal(weapon.combos.length,kit==='beam_rifle'?3:2);const layers=d.unit.layers.filter(l=>visible(l,a,d));assert.ok(layers.some(l=>l.texture.includes(kit==='beam_rifle'?'BeamSaber':'BeamJavelin')));for(let i=0;i<weapon.combos.length;i++){a.attack={slot:0,comboIndex:i};a.clipStart=0;const pose=actorLocalPose(data,a,.25);assert.ok(Number.isFinite(pose.RightArm.dir));}assert.equal(loadoutCost(data,a),kit==='beam_rifle'?700:625);}
 assert.equal(respawnSeconds(data,'MS_09','bazooka'),loadoutCost(data,'MS_09','bazooka')*.2);
});
test('server auto deploys current selection 30 seconds after ready and pauses with no available units',()=>{
 const w=new World(data,false,data.battleMap),a=w.add('a');a.deploymentRoster=[{unit:'RGM_79',kit:'machine_gun'},{unit:'MS_06F',kit:'bazooka'}];w.awaitDeployment(a);a.dead=.1;tick(w,.2);assert.ok(a.deployRemaining>29);assert.ok(w.selectDeployment(a.id,{unit:'MS_06F',kit:'bazooka'}));tick(w,29);assert.ok(a.hp<=0);tick(w,1.1);assert.ok(a.hp>0);assert.equal(a.unitId,'MS_06F');assert.equal(a.kit,'bazooka');assert.equal(a.deployRemaining,null);
 w.awaitDeployment(a);a.deploymentRoster=[];tick(w,35);assert.equal(a.hp,0);assert.equal(a.deployRemaining,null);assert.equal(w.selectDeployment(a.id,{unit:'RGM_79',kit:'machine_gun'}),false);
 a.deploymentRoster=[{unit:'RGM_79',kit:'machine_gun'}];tick(w,.1);assert.ok(a.deployRemaining>29);assert.ok(w.deploy(a.id,a.deploymentRoster[0]));
});
test('inventory ordering renumbers the same units used by formation without changing formation order',()=>{
 const profile={unit:'RGM_79',kit:'beam_spray',unitSort:'cost-up',formation:['RGM_79','RX_78_1'],loadouts:{MS_09:'bazooka'}};const ids=orderedInventory(data,profile);assert.equal(inventoryNumber(data,profile,ids[0]),1);for(const id of profile.formation)assert.equal(ids[inventoryNumber(data,profile,id)-1],id);const before=[...profile.formation];profile.unitSort='cost-down';assert.equal(new Set(orderedInventory(data,profile)).size,ids.length);assert.deepEqual(profile.formation,before);
});

test('global respawn is ten seconds while each inventory slot independently repairs at COST times two divided by ten',()=>{
 const w=new World(data,false,data.battleMap),a=w.add('a');a.deploymentRoster=[{unit:'RGM_79',kit:'beam_spray'},{unit:'MS_06F',kit:'machine_gun'},{unit:'RGM_79',kit:'beam_spray'}];w.awaitDeployment(a);assert.ok(w.deploy(a.id,{...a.deploymentRoster[0],formationSlot:0}));
 a.spawnProtectedUntil=0;a.hp=1;w.damage(a,null,{...data.weapons[1],damageComponents:{beam:100}},0);assert.equal(a.dead,10);assert.equal(a.unitReadyAt[0]-w.time,loadoutCost(data,a)*.2);assert.equal(a.unitReadyAt[2],undefined);tick(w,9.8);assert.equal(w.deploy(a.id,{...a.deploymentRoster[1],formationSlot:1}),false);tick(w,.3);assert.equal(a.dead,0);assert.equal(w.deploy(a.id,{...a.deploymentRoster[0],formationSlot:0}),false);assert.ok(w.deploy(a.id,{...a.deploymentRoster[2],formationSlot:2}));assert.ok(a.unitReadyAt[0]>w.time);
 a.spawnProtectedUntil=0;a.hp=1;w.damage(a,null,{...data.weapons[1],damageComponents:{beam:100}},0);assert.equal(a.dead,10);assert.ok(a.unitReadyAt[2]>a.unitReadyAt[0]);tick(w,10.1);assert.ok(w.deploy(a.id,{...a.deploymentRoster[1],formationSlot:1}));assert.ok(a.unitReadyAt[0]>w.time);assert.ok(a.unitReadyAt[2]>w.time);
});
test('all units repairing pauses auto sortie until one becomes available',()=>{
 const w=new World(data,false,data.battleMap),a=w.add('a');a.deploymentRoster=[{unit:'RGM_79',kit:'beam_spray'}];w.awaitDeployment(a);w.deploy(a.id,a.deploymentRoster[0]);a.spawnProtectedUntil=0;a.hp=1;w.damage(a,null,{...data.weapons[1],damageComponents:{beam:100}},0);tick(w,10.1);assert.equal(a.dead,0);assert.equal(a.deployRemaining,null);assert.equal(w.deployOptions(a).length,0);tick(w,respawnSeconds(data,a)-10);assert.equal(w.deployOptions(a).length,1);assert.ok(a.deployRemaining>29);tick(w,30);assert.ok(a.hp>0);
});
