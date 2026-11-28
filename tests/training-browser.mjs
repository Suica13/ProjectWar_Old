import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify} from './browser-helpers.mjs';
const b=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const p=await b.newPage({viewport:{width:1280,height:720}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('file:///F:/ProjectWar/client.html');await identify(p);await p.click('#openTraining');
 await p.waitForFunction(()=>ProjectWar.state?.match.training);assert.equal(await p.evaluate(()=>ProjectWar.state.match.phase),'active');
 assert.equal(await p.evaluate(()=>ProjectWar.state.actors.filter(a=>a.team===1&&a.unitId==='RGM_79').length),3);
 await p.keyboard.press('o');await p.waitForSelector('#trainingPanel[open]');
 await p.selectOption('#trainingPlayerUnit','RX_78_2');await p.click('#trainingSwitch');
 await p.waitForFunction(()=>ProjectWar.state.actors.some(a=>a.id===ProjectWar.playerId&&a.unitId==='RX_78_2'&&!a.entryActive));
 await p.keyboard.press('o');await p.selectOption('#trainingEnemyUnit','MS_09');await p.check('#trainingSpawnActive');await p.click('#trainingSpawn');
 await p.waitForFunction(()=>ProjectWar.state.actors.some(a=>a.unitId==='MS_09'&&a.team===1&&a.bot));
 await p.click('#trainingStopAll');await p.waitForFunction(()=>ProjectWar.state.actors.filter(a=>a.team===1).every(a=>!a.bot));
 await p.keyboard.press('o');assert.ok(!await p.locator('#trainingPanel').isVisible());
 await p.goto('file:///F:/ProjectWar/build/ProjectWar-Client/client.html');await identify(p);assert.equal(await p.locator('#openTraining').count(),0);assert.equal(await p.locator('#trainingPanel').count(),0);
 assert.deepEqual(errors,[]);console.log('PASS developer-only training, instant entry, O switching, spawning and AI controls');
}finally{await b.close();}
