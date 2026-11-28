import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';
const source=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),armory=readArmory(),data=compileArmaments(source,armory);
test('every unit and weapon retains its recorded BattleUniverse native balance',()=>{
 for(const model of [data,...Object.values(data.roster)])assert.equal(model.unit.stats.hp,armory.units[model.unit.id].nativeBalanceSource.hp);
 for(const entry of Object.values(armory.weapons)){if(entry.mountType==='empty'||entry.weapon.balanceTemplate)continue;assert.deepEqual(entry.weapon.damageComponents,entry.nativeBalanceSource.damageComponents);assert.equal(entry.weapon.damagePerShot,Object.values(entry.nativeBalanceSource.damageComponents).reduce((a,b)=>a+b,0));}
});
test('native magazine cycles and shared melee templates resolve across the entire roster',()=>{
 for(const m of [data,...Object.values(data.roster)])for(const w of [...m.weapons,...Object.values(m.kitMelee||{})]){
  if(w.template?.startsWith('melee_')){const template=armory.templates[w.template];assert.equal(w.combos.length,template.stages.length);for(const [i,c] of w.combos.entries()){assert.ok(m.animations[c.clip],m.unit.id+'/'+c.clip);assert.equal(c.strikes,template.stages[i].strikes);assert.deepEqual(c.swingEffects,w.meleeEffects[i]);}}
  if(['missile','cannon'].includes(w.category)&&w.type!=='beam'&&!w.balanceTemplate){assert.equal(w.tuning.magazine,w.fireCycle.length*(w.template==='missile_handheld'?1:3));assert.equal(w.volley.count,w.fireCycle.length);assert.ok(w.fireCycle.every((s,i)=>!i||s.time>=w.fireCycle[i-1].time));}
  if(w.category==='machine_gun'){const mode=/ArmGL/.test(w.id)?'burst':/ChestMG/.test(w.id)?'semi':'auto';assert.equal(w.fireMode,mode);if(mode==='auto')assert.equal(w.volley,undefined);else assert.ok(w.volley.count>=1);}
 }
});
test('machine gun primary fire stops on release without queued burst shots',()=>{
 const world=new World(data,false),a=world.add('a');world.equip(a,{unit:'RGM_79',kit:'machine_gun'});const slot=a.primarySlot;assert.equal(unitData(data,a).weapons[slot].category,'machine_gun');let shots=0;const event=world.event.bind(world);world.event=(type,payload)=>{if(type==='fire')shots++;event(type,payload);};
 world.input('a',{slot,fire:true});for(let i=0;i<60;i++)world.step(1/60);assert.ok(shots>=4);
 world.input('a',{slot,fire:false});for(let i=0;i<30;i++)world.step(1/60);const stopped=shots;for(let i=0;i<60;i++)world.step(1/60);assert.equal(shots,stopped);assert.equal(a.primaryRemaining||0,0);
});
