import {defaultClashAnimation} from '../public/animation-editor-model.js';
import {createEquipmentVariant} from '../public/equipment-variants.js';
import {equipmentFor} from '../public/editor-model.js';
﻿import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
import {editorStore,handleEditorRequest} from '../tools/editor-store.mjs';import http from 'node:http';import {once} from 'node:events';
test('local editor overwrites source and runtime, rejects stale edits and unauthorized requests',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'projectwar-editor-'));
 let server;try{
 fs.cpSync('data/armaments',path.join(root,'data/armaments'),{recursive:true});fs.mkdirSync(path.join(root,'public/assets'),{recursive:true});fs.copyFileSync('public/assets/rgm79.json',path.join(root,'public/assets/rgm79.json'));
 const store=editorStore(root),data=store.data(),unit=structuredClone(data.armory.units.RGM_79);unit.attributes.stats.hp=43210;unit.attributes.animationOverrides={Melee_Clash:structuredClone(defaultClashAnimation)};unit.attributes.animationOverrides.Melee_Clash.curves.RightArm.dir[0][1]=17;
 unit.acquisitionPreset=equipmentFor(data.armory,'RGM_79',unit.kits[0].id);assert.ok(unit.acquisitionPreset.some(r=>r.role==='secondary'&&/Common_Push/.test(r.key)));assert.ok(unit.acquisitionPreset.every(r=>r.role!=='action'));unit.aiPresets=[{name:'测试预设',rows:structuredClone(unit.acquisitionPreset)}];
 const shield=structuredClone(data.armory.shields[unit.shieldId]);shield.hp=15432;shield.hitbox.width=18;
 const weapon=structuredClone(data.armory.weapons.EF_HypeBazooka);weapon.weapon.damageProfile={direct:{components:{shell:123,beam:456},dp:321},area:{components:{beam:333},dp:222}};
 server=http.createServer((req,res)=>handleEditorRequest(store,req,res));server.listen(0,'127.0.0.1');await once(server,'listening');const url='http://127.0.0.1:'+server.address().port;
 const body={token:data.saveToken,revision:data.revision,patch:{shields:{[unit.shieldId]:shield},units:{RGM_79:unit},weapons:{EF_HypeBazooka:weapon}}},post=(value,origin=url)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json',origin},body:JSON.stringify(value)});
 assert.equal((await post(body,'https://other.example')).status,403);assert.equal((await post({...body,token:'bad'})).status,403);
 const response=await post(body);assert.equal(response.status,200);const result=await response.json();assert.notEqual(result.revision,data.revision);
 assert.equal(JSON.parse(fs.readFileSync(path.join(root,'data/armaments/units/RGM_79.json'))).attributes.stats.hp,43210);
 assert.equal(JSON.parse(fs.readFileSync(path.join(root,'public/assets/rgm79.json'))).unit.stats.hp,43210);
 const runtime=JSON.parse(fs.readFileSync(path.join(root,'public/assets/rgm79.json')));assert.equal(runtime.unit.shield.hp,15432);assert.equal(runtime.unit.animationOverrides.Melee_Clash.curves.RightArm.dir[0][1],17);assert.equal(runtime.roster.RGM_79_Commander.unit.shield.hp,15432);assert.equal(store.data().armory.shields[unit.shieldId].hitbox.width,18);assert.equal(runtime.unit.defaultWeaponKit,'__preset_player');assert.ok(runtime.weaponLoadouts.__preset_player.secondary.some(k=>/Common_Push/.test(k)));assert.deepEqual(runtime.weaponLoadouts.__preset_player.actions,[]);assert.deepEqual(runtime.unit.aiWeaponKits,['__preset_ai_0']);assert.equal(runtime.loadoutLibrary.EF_HypeBazooka.weapon.explosionDp,222);assert.equal(runtime.loadoutLibrary.EF_HypeBazooka.weapon.nativePayload.DpDamage,321);
 assert.equal(store.data().armory.units.RGM_79.aiPresets[0].name,'测试预设');
 assert.equal((await post(body)).status,409);
 unit.attributes.stats.hp=44000;body.revision=result.revision;assert.equal((await post(body)).status,200);
 assert.equal(store.data().armory.units.RGM_79.attributes.stats.hp,44000);

 for(const section of ['weapons','shields']){
  let current=store.data();const source=section==='weapons'?'EF_100mmMG':unit.shieldId,id='Test_'+section+'_Variant';
  const value=createEquipmentVariant(current.armory,section,source,id,'测试变体');
  let result=store.save({token:current.saveToken,revision:current.revision,patch:{[section]:{[id]:value}}});
  assert.equal(store.data().armory[section][id].variantOf,source);assert.ok(fs.existsSync(path.join(root,'data/armaments',section,id+'.json')));
  current=store.data();const ref=structuredClone(current.armory.units.RGM_79);if(section==='shields'){ref.shieldCandidates??=[ref.shieldId];ref.shieldCandidates.push(id);}else{ref.mainWeaponSlots??={};ref.mainWeaponSlots['1']=[id];}
  store.save({token:current.saveToken,revision:current.revision,patch:{units:{RGM_79:ref}}});current=store.data();
  assert.throws(()=>store.save({token:current.saveToken,revision:current.revision,patch:{[section]:{[id]:null}}}),/引用/);
  if(section==='shields')ref.shieldCandidates=ref.shieldCandidates.filter(k=>k!==id);else delete ref.mainWeaponSlots['1'];
  store.save({token:current.saveToken,revision:current.revision,patch:{units:{RGM_79:ref}}});current=store.data();
  store.save({token:current.saveToken,revision:current.revision,patch:{[section]:{[id]:null}}});assert.equal(store.data().armory[section][id],undefined);assert.ok(!fs.existsSync(path.join(root,'data/armaments',section,id+'.json')));if(section==='shields')assert.equal(JSON.parse(fs.readFileSync(path.join(root,'public/assets/rgm79.json'))).shieldLibrary[id],undefined);
 }
 }finally{if(server)await new Promise(resolve=>server.close(resolve));fs.rmSync(root,{recursive:true,force:true});}
});


test('stale editor saves unrelated entries without overwriting external changes and rejects same-entry conflicts',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'projectwar-editor-merge-'));
 try{
  fs.cpSync('data/armaments',path.join(root,'data/armaments'),{recursive:true});fs.mkdirSync(path.join(root,'public/assets'),{recursive:true});fs.copyFileSync('public/assets/rgm79.json',path.join(root,'public/assets/rgm79.json'));
  const store=editorStore(root),snapshot=store.data(),key='EF_HypeBazooka',original=snapshot.armory.weapons[key],edited=structuredClone(original);edited.weapon.name='Edited weapon';
  const file=path.join(root,'data/armaments/units/RGM_79.json'),unit=JSON.parse(fs.readFileSync(file));unit.attributes.stats.hp+=100;fs.writeFileSync(file,JSON.stringify(unit));
  const body={token:snapshot.saveToken,revision:snapshot.revision,patch:{weapons:{[key]:edited}},base:{weapons:{[key]:original}}};
  const result=store.save(body);assert.equal(result.armory.units.RGM_79.attributes.stats.hp,unit.attributes.stats.hp);assert.equal(result.armory.weapons[key].weapon.name,'Edited weapon');
  assert.equal(JSON.parse(fs.readFileSync(file)).attributes.stats.hp,unit.attributes.stats.hp);
  edited.weapon.name='Stale overwrite';assert.throws(()=>store.save(body),e=>e.status===409&&e.message.includes(key));
  assert.equal(store.data().armory.weapons[key].weapon.name,'Edited weapon');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
