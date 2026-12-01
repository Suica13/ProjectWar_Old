import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {startOffline} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('file:///F:/ProjectWar/client.html');await startOffline(page,1);
 await page.waitForFunction(()=>{const a=ProjectWar.state?.actors.find(a=>a.id===ProjectWar.playerId);return a?.hp>0&&!a.entryActive&&ProjectWar.state.match.phase==='active'&&document.querySelector('#sortieOverlay').hidden;});
 const order=await page.evaluate(()=>{const a=ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId),base=a.unitId===ProjectWar.data.unit.id?ProjectWar.data:ProjectWar.data.roster[a.unitId],kit=base.weaponLoadouts[a.kit];return kit.mainOrders[kit.main.findIndex(k=>base.loadoutLibrary[k].weapon.actionWeapon)];});
 await page.evaluate(()=>document.activeElement?.blur());await page.locator('#game').click({position:{x:1000,y:500}});await page.keyboard.press('Digit'+order);await page.waitForFunction(()=>{const a=ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId),base=a.unitId===ProjectWar.data.unit.id?ProjectWar.data:ProjectWar.data.roster[a.unitId];return base.weapons[a.slot]?.actionWeapon&&!a.switchUntil;});await page.mouse.move(1100,540);console.log('Click target',await page.evaluate(()=>document.elementFromPoint(1100,540)?.outerHTML.slice(0,150)));await page.mouse.down();
 const ignition=await page.waitForFunction(()=>{const a=ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId);return a?.attack?.skill?{boost:a.boosting,skill:true,duration:a.attack.duration,overheated:a.overheated}:false;});
 assert.deepEqual(await ignition.jsonValue(),{boost:true,skill:true,duration:1,overheated:true});await page.mouse.up();
 await page.screenshot({path:'tmp/verification/tackle-ignition.png'});
 await page.waitForFunction(()=>{const a=ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId);return !a.attack&&a.overheated&&!a.boosting});
 assert.deepEqual(errors,[]);console.log('PASS primary weapon fire starts tackle and ends in overheat without holding Shift');
}catch(e){console.log('State',await page.evaluate(()=>{const a=ProjectWar.state?.actors.find(a=>a.id===ProjectWar.playerId);return {match:ProjectWar.state?.match,slot:a?.slot,input:a?.input,attack:a?.attack,heat:a?.heat,overheated:a?.overheated,kit:a?.kit,entry:a?.entryActive,clip:a?.clip};}),errors);throw e;}finally{await browser.close()}
