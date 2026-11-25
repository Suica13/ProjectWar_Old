import { identify, startOffline } from "./browser-helpers.mjs";
﻿import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const p=await browser.newPage({viewport:{width:1920,height:1080}});const errors=[];p.on('pageerror',e=>errors.push(e.message));
try {
 await p.goto('file:///F:/ProjectWar/client.html');await p.waitForFunction(()=>ProjectWar.data&&!document.querySelector('#launch').disabled);
  await identify(p);
 await p.click('[data-section="base"]');await p.click('[data-page="hangar"]');await p.selectOption('#weaponKit','machine_gun');await startOffline(p);
  await p.click("#confirmDeployment");
 await p.waitForFunction(()=>ProjectWar.state?.actors.length===4);await p.mouse.move(1600,500);await p.mouse.down();
 await p.waitForFunction(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId).ammo[3]===0);await p.mouse.up();await p.mouse.click(1600,500);
 await p.waitForFunction(()=>ProjectWar.presentation.audio.dryFire===1);
 await p.keyboard.press('r');await p.waitForFunction(()=>ProjectWar.presentation.audio.reloadStart===1);
 await p.screenshot({path:'tmp/verification/reload-animation.png'});
 await p.waitForFunction(()=>ProjectWar.presentation.audio.reloadEnd===1);
 assert.equal(await p.evaluate(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId).ammo[3]),30);
 assert.deepEqual(await p.evaluate(()=>ProjectWar.presentation.audioErrors),[]);assert.deepEqual(errors,[]);
 console.log('PASS Duel empty/reload start/end audio playback, reload animation rendering, magazine refill');
}finally{await browser.close()}
