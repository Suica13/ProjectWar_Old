import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {identify} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 assert.ok(await page.locator('[data-section="contact"]').isDisabled());assert.ok(await page.locator('[data-section="catalog"]').isDisabled());
 await page.click('[data-section="base"]');await page.click('[data-page="dorm"]');await page.click('#createCustomPilot');
 await page.getByRole('textbox',{name:'驾驶员名称',exact:true}).fill('Test Pilot');
 await page.locator('[data-stat="shooting"][data-amount="5"]').click();await page.click('#savePilot');
 assert.equal(await page.locator('.dorm-pilot-card[data-pilot]').count(),1);
 await page.click('[data-page="formation"]');await page.locator('.formation-assign').first().click();
 await page.locator('.pilot-choice-row button').first().click();
 let state=JSON.parse(await page.evaluate(()=>localStorage.getItem('projectwar-profile')));
 assert.equal(state.pilots[0].stats.shooting,105);assert.equal(Object.keys(state.unitPilots).length,1);assert.equal(Object.values(state.unitPilots)[0].name,'Test Pilot');
 await page.reload();await page.click('[data-section="base"]');await page.click('[data-page="dorm"]');assert.equal(await page.locator('.dorm-pilot-card[data-pilot]').count(),1);
 await page.click('[data-page="warehouse"]');assert.equal(await page.locator('.item-storage-slot.empty').count(),24);
 for(const width of [1920,1280,900]){await page.setViewportSize({width,height:720});for(const name of ['dorm','warehouse']){await page.click('[data-page="'+name+'"]');const bounds=await page.locator('[data-base-page="'+name+'"]').boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width+2);}}
 await page.evaluate(()=>{const p=JSON.parse(localStorage.getItem('projectwar-profile'));p.pilots.push({...p.pilots[0],id:'reward-test',name:'Reward Pilot',stored:true,rewardSource:'Mission'});localStorage.setItem('projectwar-profile',JSON.stringify(p));});
 await page.reload();await page.click('[data-section="base"]');await page.click('[data-page="dorm"]');
 await page.getByRole('button',{name:'PMC保管库',exact:true}).click();await page.locator('[data-pilot="reward-test"]').click();await page.getByRole('button',{name:'领取',exact:true}).click();
 assert.equal(await page.locator('[data-pilot="reward-test"]').count(),0);
 await page.getByRole('button',{name:'PMC驾驶员',exact:true}).click();assert.equal(await page.locator('[data-pilot="reward-test"]').count(),1);
 await page.locator('[data-pilot="reward-test"]').click();assert.equal(await page.getByRole('button',{name:'移入保管库',exact:true}).count(),0);await page.getByRole('button',{name:'关闭',exact:true}).click();
 assert.deepEqual(errors,[]);console.log('PASS pilot create, points, assign, persist; locked tabs, warehouse and responsive bounds');
}finally{await browser.close();}
