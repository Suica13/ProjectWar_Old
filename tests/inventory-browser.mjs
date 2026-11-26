import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {identify} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 await page.click('[data-section="base"]');await page.click('[data-page="customize"]');
 assert.match(await page.locator('[data-page="customize"]').textContent(),/\u5355\u4f4d/);
 assert.deepEqual(await page.locator('#customUnitList .inventory-serial').allTextContents(),['1','2','3','4','5','6','7']);
 const badge=await page.locator('.custom-unit-card').first().evaluate(e=>{const a=e.getBoundingClientRect(),b=e.querySelector('.inventory-serial').getBoundingClientRect();return {x:b.x-a.x,y:b.y-a.y}});assert.ok(badge.x<15&&badge.y<15);
 await page.fill('#unitSearch','RX_77');assert.equal(await page.locator('#customUnitList .custom-unit-card').count(),1);
 await page.fill('#unitSearch','');await page.selectOption('#unitFaction','ZEON');assert.equal(await page.locator('#customUnitList .custom-unit-card').count(),3);
 await page.selectOption('#unitFaction','');await page.selectOption('#unitRole','support');assert.ok(await page.locator('#customUnitList .custom-unit-card').count()>0);
 await page.selectOption('#unitRole','');const eras=await page.locator('#unitEra option').evaluateAll(es=>es.map(e=>e.value).filter(Boolean));assert.ok(eras.length>0);await page.selectOption('#unitEra',eras[0]);assert.ok(await page.locator('#customUnitList .custom-unit-card').count()>0);await page.selectOption('#unitEra','');
 await page.selectOption('#unitSort','cost-down');const unitCosts=(await page.locator('#customUnitList .custom-card-cost').allTextContents()).map(c=>Number(c.match(/^[0-9]+/)[0]));assert.deepEqual(unitCosts,[...unitCosts].sort((a,b)=>b-a));await page.selectOption('#unitSort','name');await page.screenshot({path:'tmp/verification/unit-list-filters.png'});
 await page.click('[data-page="formation"]');await page.locator('.formation-switch').nth(0).click();
 assert.equal(await page.locator('#formationPickerCards .custom-unit-card').count(),7);
 await page.fill('#formationSearch','RX_77');assert.equal(await page.locator('#formationPickerCards .custom-unit-card').count(),1);
 await page.fill('#formationSearch','');await page.selectOption('#formationFilter','support');assert.ok(await page.locator('#formationPickerCards .custom-unit-card').count()>0);
 await page.selectOption('#formationFilter','');await page.selectOption('#formationSort','cost-down');
 const costs=await page.locator('#formationPickerCards .custom-card-cost').allTextContents();const numbers=costs.map(c=>Number(c.match(/^[0-9]+/)[0]));assert.deepEqual(numbers,[...numbers].sort((a,b)=>b-a));
 await page.selectOption('#formationSort','name');await page.screenshot({path:'tmp/verification/formation-picker-filter.png'});
 await page.click('#formationPickerCards [data-unit="RX_77_2"]');
 await page.locator('.formation-switch').nth(1).click();assert.ok(await page.locator('#formationPickerCards [data-unit="RX_77_2"]').isDisabled());assert.ok(await page.locator('#formationPickerCards [data-unit="MS_06F"]').isEnabled());await page.keyboard.press('Escape');
 await page.reload();await identify(page);await page.click('[data-section="base"]');await page.click('[data-page="formation"]');await page.locator('.formation-switch').nth(1).click();assert.ok(await page.locator('#formationPickerCards [data-unit="RX_77_2"]').isDisabled());await page.keyboard.press('Escape');
 await page.locator('.formation-customize').first().click();assert.equal(await page.locator('#weaponKit').inputValue(),'kit_2');await page.screenshot({path:'tmp/verification/unit-inventory.png'});
 assert.deepEqual(errors,[]);console.log('PASS inventory serial positions, single-owned formation limit, persistence and Guncannon kit');
}finally{await browser.close()}
