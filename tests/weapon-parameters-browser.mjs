import {chromium} from 'playwright';import assert from 'node:assert/strict';import {PARAMETER_KINDS,parameterFields} from '../public/weapon-parameters.js';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('file:///F:/ProjectWar/admin/balance-editor.html');await page.selectOption('#kind','weapons');await page.fill('#search','EF_100mmMG');await page.locator('#list button').filter({hasText:/EF_100mmMG$/}).click();
 assert.equal(await page.locator('.weapon-parameter-form input[type=number]').count(),11);assert.equal(await page.locator('[data-path^="weapon.nativePayload"]').count(),0);assert.equal(await page.locator('#form textarea').count(),0);
 await page.locator('[data-parameter="damage"]').fill('1234');await page.locator('[data-parameter="speed"]').fill('456');await page.locator('[data-parameter="lifetime"]').fill('2.5');
 assert.equal(await page.evaluate(()=>BalanceEditor.data.weapons.EF_100mmMG.weapon.tuning.speed),456);
 await page.reload();await page.selectOption('#kind','weapons');await page.fill('#search','EF_100mmMG');await page.locator('#list button').filter({hasText:/EF_100mmMG$/}).click();assert.equal(await page.locator('[data-parameter="damage"]').inputValue(),'1234');
 for(const kind of Object.keys(PARAMETER_KINDS)){
  await page.selectOption('[data-parameter="kind"]',kind);
  for(const key of parameterFields(kind)){if(key==='vulnerable'){assert.equal(await page.locator('[data-intercept]').count(),6);}else assert.equal(await page.locator('[data-parameter="'+key+'"]').count(),1,kind+'/'+key);}
 }
 await page.selectOption('[data-parameter="kind"]','missile');await page.locator('[data-intercept="beam"]').check();await page.locator('[data-intercept="melee"]').uncheck();assert.deepEqual(await page.evaluate(()=>BalanceEditor.data.weapons.EF_100mmMG.weapon.projectile.interceptedBy),['vulcan','beam']);
 await page.locator('[data-parameter="speed"]').fill('-1');assert.equal(await page.locator('[data-parameter="speed"]').evaluate(e=>e.checkValidity()),false);await page.locator('[data-parameter="speed"]').fill('1000');assert.equal(await page.locator('[data-parameter="speed"]').evaluate(e=>e.checkValidity()),true);
 await page.screenshot({path:'tmp/verification/weapon-parameters.png'});assert.deepEqual(errors,[]);console.log('PASS all 23 parameter panels, clean fields, persistence, interception checkboxes, validation recovery');
}finally{await browser.close();}
