import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json','utf8'));
for(const [id,base] of [['MS_06T','MS_06F'],['RGM_79T','RGM_79_E']])test(id+' uses reference balance and distinct trainer art',()=>{
 const a=data.roster[id],b=data.roster[base];assert.ok(a);assert.equal(a.unit.id,id);assert.equal(a.unit.code,id);
 for(const key of ['stats','mobility','defenses','attackBonuses','boostCapacity','abilities'])assert.deepEqual(a.unit[key],b.unit[key],key);
 assert.deepEqual(a.weapons.map(w=>[w.id,w.damagePerShot,w.tuning]),b.weapons.map(w=>[w.id,w.damagePerShot,w.tuning]));
 assert.ok(a.unit.layers.some(l=>l.texture.startsWith(id+'_')));
 for(const file of Object.values(a.unit.materials.textures)){const p=file.startsWith('@/')?path.join('public/assets',file.slice(2)):path.join('public/assets/units',id,file);assert.ok(fs.existsSync(p),p);}
 assert.equal(a.unit.wip,true);
});
test('runtime unit IDs and display codes use underscores',()=>{for(const m of [data,...Object.values(data.roster)]){assert.ok(!m.unit.id.includes('-'));assert.ok(!m.unit.code?.includes('-'));}});
