import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify,startOffline} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true}),page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('http://127.0.0.1:4174');await identify(page);
 await page.click('[data-section="base"]');await page.click('[data-page="formation"]');await page.locator('.formation-switch').first().click();await page.click('#formationPickerCards [data-unit="RGM_79_G_SP"]');await page.locator('.formation-kit').first().selectOption('kit_2');
 await startOffline(page,0);await page.waitForFunction(()=>ProjectWar.state?.match.phase==='active',{},{timeout:35000});
 await page.mouse.move(1600,500);await page.waitForTimeout(1200);const before=await page.evaluate(()=>ProjectWar.camera);
 await page.mouse.click(1600,500,{button:'right'});await page.waitForFunction(()=>ProjectWar.camera.scoped);await page.waitForTimeout(1200);const after=await page.evaluate(()=>({camera:ProjectWar.camera,me:ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId)}));
 assert.equal(after.camera.zoom,before.zoom);assert.ok(after.camera.pan.x>before.pan.x*1.5);assert.equal(after.me.lock,null);
 await page.screenshot({path:'tmp/verification/sniper-scope.png'});await page.mouse.click(1600,500,{button:'right'});await page.waitForFunction(()=>!ProjectWar.camera.scoped);assert.deepEqual(errors,[]);console.log('PASS right-click scope, extended camera offset, unchanged zoom, no enemy lock and toggle exit');
}finally{await browser.close();}
