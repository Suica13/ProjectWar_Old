import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {startOffline} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('file:///F:/ProjectWar/client.html');await startOffline(page,0);await page.click('#confirmDeployment');
 await page.mouse.move(960,250);await page.keyboard.press('KeyE');
 await page.waitForFunction(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId)?.attack?.skill);
 await page.waitForTimeout(80);
 await page.screenshot({path:"tmp/verification/tackle-ignition.png"});
 await page.waitForTimeout(450);
 const active=await page.evaluate(()=>{const a=ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId);return {boost:a.boosting,skill:a.attack?.skill,duration:a.attack?.duration}});
 assert.deepEqual(active,{boost:true,skill:true,duration:1});
 await page.screenshot({path:'tmp/verification/one-second-tackle.png'});
 await page.waitForFunction(()=>{const a=ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId);return !a.attack&&a.overheated&&!a.boosting});
 assert.deepEqual(errors,[]);console.log('PASS skill key starts sustained one-second boost and ends in overheat without holding Shift');
}finally{await browser.close()}
