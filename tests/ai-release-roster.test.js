import test from 'node:test';import assert from 'node:assert/strict';import {aiUnitCandidates,randomBot} from '../public/ai.js';
const model=(id,wip)=>({unit:{id,wip,weaponKits:[{id:'default'}],aiWeaponKits:['ai-a','ai-b']}});
test('AI randomly uses every non-WIP unit including units outside the former shortlist',()=>{const data={...model('wip-root',true),roster:{'new-a':model('new-a',false),'wip-b':model('wip-b',true),'new-c':model('new-c',false)}};assert.deepEqual(aiUnitCandidates(data),['new-a','new-c']);assert.equal(randomBot(data,1,0,()=>0).loadout.unit,'new-a');assert.equal(randomBot(data,2,1,()=>.999).loadout.unit,'new-c');for(let i=0;i<100;i++)assert.ok(['new-a','new-c'].includes(randomBot(data,i).loadout.unit));data.roster['new-a'].unit.wip=true;assert.equal(randomBot(data,1).loadout.unit,'new-c');data.roster['new-c'].unit.wip=true;assert.throws(()=>randomBot(data,1),/non-WIP/);});

test('space bots choose four compatible units and revalidate after map changes',async()=>{
 const data=JSON.parse((await import('node:fs')).readFileSync('public/assets/rgm79.json'));
 const {adaptBotLoadout}=await import('../public/ai.js');const map={environment:'space'},ids=aiUnitCandidates(data,map);
 assert.ok(ids.length);for(const id of ids){const m=id===data.unit.id?data:data.roster[id];assert.ok(m.unit.stats.adaptability.space>=90);}
 for(let i=0;i<20;i++){const bot=randomBot(data,i,0,Math.random,map);assert.equal(bot.loadout.formation.length,4);assert.ok(bot.loadout.formation.every(id=>ids.includes(id)));}
 const bot={team:1,loadout:{unit:'RGM_79_G',formation:['RGM_79_G']}};adaptBotLoadout(data,bot,map);assert.ok(bot.loadout.formation.every(id=>ids.includes(id)));
});
