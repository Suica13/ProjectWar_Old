import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {formationEligibility} from '../public/formation-rules.js';import {formationLoadouts,loadoutCost,unitData} from '../public/catalog.js';import {randomBot,adaptBotLoadout} from '../public/ai.js';import {World} from '../public/simulation.js';import {NATIVE_PVP_MAPS} from '../public/native-pvp-maps.js';import {PVP_MAPS} from '../public/pvp-map-catalog.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
const loadout={unit:'RGM_79',kit:'beam_spray'},cost=loadoutCost(data,loadout.unit,loadout.kit),roster=Array.from({length:4},()=>({...loadout}));
test('formation warnings stack and budget disables third, fourth, second, then first',()=>{
 const rules={factionRestriction:false,formationCostLimit:cost*3};let result=formationEligibility(data,roster,rules,0);assert.deepEqual(result.available.map(c=>c.index),[0,1,3]);assert.ok(result.entries.every(c=>c.reasons.includes('formation')));
 result=formationEligibility(data,roster,{...rules,formationCostLimit:cost*2},0);assert.deepEqual(result.available.map(c=>c.index),[0,1]);
 result=formationEligibility(data,roster,{unitCostLimit:cost-1,formationCostLimit:cost,factionRestriction:true},1);assert.deepEqual(new Set(result.entries[0].reasons),new Set(['unit','formation','faction']));assert.equal(result.available.length,0);
});
test('authoritative deployment preserves slots and rejects budget-disabled choices',()=>{
 const w=new World(data,false,data.battleMap),a=w.add('cost-test');w.match.factionRules={factionRestriction:false,formationCostLimit:cost*3};a.deploymentRoster=roster;w.awaitDeployment(a);
 assert.equal(w.deploy(a.id,{...loadout,formationSlot:2}),false);assert.equal(w.deploy(a.id,{...loadout,formationSlot:3}),true);assert.equal(a.deploymentSlot,3);
});
test('AI generates legal formations under both limits and revalidates changed room rules',()=>{
 for(const team of [0,1])for(let i=0;i<15;i++){const rules={factionRestriction:true,unitCostLimit:450,formationCostLimit:1000},b=randomBot(data,i,team,Math.random,{},rules),r=formationEligibility(data,formationLoadouts(data,b.loadout),rules,team);assert.equal(r.invalid,false);assert.ok(r.available.length);assert.ok(r.total<=1000);
 const tighter={...rules,formationCostLimit:500};adaptBotLoadout(data,b,{},tighter);assert.equal(formationEligibility(data,formationLoadouts(data,b.loadout),tighter,team).invalid,false);}
});
test('native maps retain water, HQ markers, control points and existing image assets',()=>{
 assert.deepEqual(NATIVE_PVP_MAPS.map(m=>[m.bases.length,m.points.length]),[[2,4],[4,9]]);
 for(const m of NATIVE_PVP_MAPS){assert.ok(PVP_MAPS.includes(m));assert.match(m.name,/^\[S\]/);assert.equal(m.waterTileMask.length,m.columns*m.rows);assert.ok(m.waterTileMask.includes('1'));assert.ok(m.sprites.some(s=>s.canopy));assert.ok(m.obstacles.every(o=>o.headquarters));for(const file of new Set([...m.terrainChunks,...m.sprites,...m.tilesets].map(s=>s.file)))assert.ok(fs.existsSync('public/assets/'+file),file);}
});
test('space rejects mortar targeting and direct emissions without spending ammunition',()=>{
 const w=new World(data,false,data.battleMap);w.map={...w.map,environment:'space'};const a=w.add('mortar',false,1000,1000,'RX_75');const m=unitData(data,a),slot=m.weapons.findIndex(w=>w.mortar),ammo=a.ammo[slot];assert.ok(slot>=0);
 w.input(a.id,{slot:a.slot,artillery:{slot,x:1300,y:1000,nonce:1}});for(let i=0;i<120;i++)w.step(1/60);assert.ok(!a.artillery);assert.equal(w.projectiles.length,0);assert.equal(a.ammo[slot],ammo);w.emit(a,slot,true);assert.equal(a.ammo[slot],ammo);assert.equal(w.projectiles.length,0);
});
