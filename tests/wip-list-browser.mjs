import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify,startOffline} from './browser-helpers.mjs';
const b=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const p=await b.newPage({viewport:{width:1280,height:720}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.goto('file:///F:/ProjectWar/client.html');await identify(p);await p.click('[data-section="base"]');await p.click('[data-page="formation"]');
 assert.equal(await p.locator('#formationInventory .custom-unit-card').first().getAttribute('data-unit'),'RGM_79_G');
 assert.ok((await p.locator('#formationInventory .custom-card-id').nth(1).textContent()).includes('WIP'));
 await p.goto('file:///F:/ProjectWar/build/ProjectWar-Client/client.html');await identify(p);await p.click('[data-section="base"]');await p.click('[data-page="formation"]');
 assert.equal(await p.locator('#formationInventory .custom-unit-card').count(),1);
 assert.equal(await p.locator('#formationInventory .custom-unit-card').first().getAttribute('data-unit'),'RGM_79_G');
 await startOffline(p,0);await p.waitForFunction(()=>ProjectWar.state?.match.phase==='active',null,{timeout:30000});
 assert.ok(await p.evaluate(()=>ProjectWar.state.actors.filter(a=>a.id===ProjectWar.playerId).every(a=>a.unitId==='RGM_79_G')));
 assert.deepEqual(errors,[]);console.log('PASS dev WIP order and ground-GM-only release battle');
}finally{await b.close();}
