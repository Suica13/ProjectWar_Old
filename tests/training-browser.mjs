import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify,startTraining} from './browser-helpers.mjs';
const b=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{for(const production of [false,true]){const p=await b.newPage({viewport:{width:1280,height:720}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('file:///F:/ProjectWar/'+(production?'build/ProjectWar-Client/':'')+'client.html?standalone=1');await identify(p);await p.click('[data-section="lobby"]');await startTraining(p);
 assert.equal(await p.evaluate(()=>ProjectWar.state.match.phase),'active');assert.equal(await p.evaluate(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId).entryActive),false);
 await p.keyboard.press('o');if(production){assert.equal(await p.locator('#trainingPanel').isVisible(),false);await p.click('#trainingControls');}await p.waitForSelector('#trainingPanel[open]');
 assert.equal(await p.locator('#trainingEditPlayer').count(),production?0:1);
 const locations=await p.locator('#trainingSpawnLocation option').evaluateAll(es=>es.map(e=>e.value));assert.ok(locations.length>2);await p.selectOption('#trainingSpawnLocation',locations[1]);await p.selectOption('#trainingEnemyUnit','MS_09');await p.check('#trainingSpawnActive');await p.click('#trainingSpawn');
 await p.waitForFunction(()=>ProjectWar.state.actors.some(a=>a.unitId==='MS_09'&&a.team===1&&a.bot));await p.click('#trainingStopAll');await p.waitForFunction(()=>ProjectWar.state.actors.filter(a=>a.team===1).every(a=>!a.bot));assert.deepEqual(errors,[]);await p.close();console.log('PASS training entry, controls and numbered spawn points: '+(production?'client':'developer'));}
}finally{await b.close();}
