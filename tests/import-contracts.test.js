import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {projectWarAttributes} from '../public/armament-compiler.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('new imports normalize durability, energy, resistance and water adaptation once',()=>{
 const native={stats:{hp:12345,en:600,cost:250,adaptability:{ground:100,water:50}},defenses:{shell:{percent:20,flat:100},beam:{percent:10,flat:30},melee:{percent:40,flat:80},dp:{percent:20,flat:10}}};
 const converted=projectWarAttributes(native);
 assert.equal(converted.stats.hp,19500);assert.equal(converted.stats.en,900);assert.equal(converted.stats.adaptability.water,75);
 for(const k of ['shell','beam','melee','dp'])for(const f of ['percent','flat'])assert.equal(converted.defenses[k][f],native.defenses[k][f]/2);
 assert.equal(native.stats.hp,12345);assert.equal(native.stats.adaptability.water,50);
 assert.deepEqual(projectWarAttributes(converted),converted);
 converted.stats.hp=43210;converted.stats.en=777;converted.defenses.beam.percent=17;
 assert.deepEqual(projectWarAttributes(converted),converted);
});
test('compiled unit textures and animation dependencies exist after equipment asset deduplication',()=>{
 for(const model of [data,...Object.values(data.roster)]){
  const id=model.unit.id;
  for(const file of Object.values(model.unit.materials.textures)){
   const target=file.startsWith('@/')?path.join('public/assets',file.slice(2)):path.join('public/assets/units',id,file);
   assert.ok(fs.existsSync(target),id+'/'+file);
  }
  for(const w of model.unit.vehicleController?[]:model.weapons){
   for(const clip of [w.clip,...(w.combos||[]).map(c=>c.clip)].filter(Boolean))assert.ok(model.animations[clip],id+'/'+w.id+'/'+clip);
  }
 }
});
