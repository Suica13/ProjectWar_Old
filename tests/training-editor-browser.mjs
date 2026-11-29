import {startTraining} from './browser-helpers.mjs';
import {spawn} from 'node:child_process';import {once} from 'node:events';import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify} from './browser-helpers.mjs';
const child=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});const [log]=await once(child.stdout,'data'),port=String(log).match(/:(\d+)/)[1];const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:'+port);await identify(page);
 const profile=await page.evaluate(()=>localStorage.getItem('projectwar-profile'));
 await page.evaluate(()=>{window.editorWrites=[];window.showDirectoryPicker=()=>{throw Error('Directory picker must not open for local-service saves');};});
 await page.route('**/editor-save',async route=>{const body=route.request().postDataJSON();assert.ok(body.token);assert.ok(body.revision);await page.evaluate(body=>{for(const section of ['units','weapons'])for(const[id,value]of Object.entries(body.patch[section]))editorWrites.push({key:'data/armaments/'+section+'/'+id+'.json',text:JSON.stringify(value)});},body);await route.fulfill({json:{revision:'browser-test-saved',files:3}});});
 await startTraining(page);await page.keyboard.press('KeyO');await page.click('#trainingEditPlayer');await page.waitForSelector('#trainingUnitEditor[open] #unitEditorCancel');
 const time=await page.evaluate(()=>ProjectWar.state.time);await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>ProjectWar.state.time),time);
 await page.locator('.unit-editor-module').first().locator('summary').first().click();await page.fill('[data-path="attributes.stats.hp"]','43210');
 const gun=page.locator('.editor-weapon-card[data-weapon-key="EF_BeamSprayGun"]');await gun.locator('details>summary').first().click();await gun.locator('[data-path="weapon.damagePerShot"]').fill('2222');
 await page.click('#unitEditorToggle');await page.waitForFunction(()=>document.querySelector('#unitEditorToggle')?.textContent==='\u7f16\u8f91');
 assert.equal(await page.evaluate(()=>ProjectWar.data.weapons[1].damagePerShot),2222);assert.ok(await page.evaluate(()=>ProjectWar.state.actors.filter(a=>a.unitId==='RGM_79').every(a=>a.hp===43210)));
 assert.ok(await page.evaluate(()=>editorWrites.some(e=>e.key==='data/armaments/units/RGM_79.json')));
 await page.click('#closeCustomize');await page.waitForFunction(()=>!document.querySelector('#trainingUnitEditor').open);await page.waitForTimeout(100);assert.ok(await page.evaluate(t=>ProjectWar.state.time>t,time));
 await page.keyboard.press('KeyO');await page.locator('.training-edit-enemy').first().click();await page.locator('.unit-editor-module').first().locator('summary').first().click();await page.fill('[data-path="attributes.stats.hp"]','999');await page.click('#closeCustomize');assert.equal(await page.evaluate(()=>ProjectWar.data.unit.stats.hp),43210);
 assert.equal(await page.evaluate(()=>localStorage.getItem('projectwar-profile')),profile);assert.deepEqual(errors,[]);console.log('PASS training editor: pause, save files, immediate unit/shared weapon updates, resume, enemy editing, cancel, formation unchanged');
}finally{await browser.close();child.kill();await once(child,'exit');}
