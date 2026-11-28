import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const page=await browser.newPage({viewport:{width:1280,height:720}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
const bounds=async selector=>{const loc=page.locator(selector).first();await loc.scrollIntoViewIfNeeded();const b=await loc.boundingBox(),v=page.viewportSize();assert.ok(b&&b.x>=-1&&b.y>=-1&&b.x+b.width<=v.width+1&&b.y+b.height<=v.height+1,selector+JSON.stringify(b));};
for(const [width,height] of [[1440,900],[1280,720],[1000,650],[900,600]]){
 await page.setViewportSize({width,height});await page.click('[data-section="lobby"]');await bounds('#openBattle');await page.click('#openBattle');await page.click('#openServers');await bounds('#serverAddress');await bounds('[data-close="serverConnect"]');await page.click('[data-close="serverConnect"]');
 await page.click('[data-section="base"]');const n=await page.locator('#facilityCards button').count();for(let i=0;i<n;i++){const button=page.locator('#facilityCards button').nth(i);await button.click();await bounds('#closeFacility');await page.click('#closeFacility');}
 await page.click('[data-page="formation"]');await bounds('.formation-customize');await page.locator('.formation-customize').first().click();await bounds('#weaponKit');await bounds('.unit-info-tabs button');await bounds('.custom-parts .custom-panel-title');await bounds('.custom-weapon-details .custom-panel-title');await bounds('#closeCustomize');await page.click('#closeCustomize');
 await page.click('[data-section="lobby"]');await page.click('#openBattle');await page.click('#createOfflineRoom');if(await page.locator('#roomCreate').isVisible())await page.click('#confirmCreateRoom');await page.waitForSelector('#roomPanel:not([hidden])');await bounds('#leaveRoom');await page.click('#roomSettingsTab');await bounds('#roomMapPreview');await page.click('#roomSeatsTab');await bounds('#roomFormation');await page.click('#leaveRoom');
 console.log('PASS all menu pages',width,height);
}
assert.deepEqual(errors,[]);
}finally{await browser.close()}
