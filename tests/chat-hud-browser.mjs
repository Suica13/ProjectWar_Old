import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {startOffline} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
 await page.goto('file:///F:/ProjectWar/client.html');await startOffline(page,0);await page.click('#confirmDeployment');
 assert.equal(await page.locator('#chat').evaluate(e=>getComputedStyle(e).visibility),'hidden');
 const point=await page.locator('[data-slot="0"]').boundingBox();
 const x=point.x+point.width/2,y=point.y+point.height/2;
 assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y).id,{x,y}),'game');
 await page.mouse.click(x,y);await page.waitForTimeout(100);
 assert.equal(await page.evaluate(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId).slot),1);
 await page.keyboard.press('Enter');await page.waitForTimeout(350);
 assert.equal(await page.locator('#chatInput').evaluate(e=>e===document.activeElement),true);
 await page.fill('#chatInput','HUD chat verification');await page.keyboard.press('Enter');
 await page.waitForTimeout(500);
 assert.equal(await page.locator('#chatForm').isVisible(),false);
 assert.equal(await page.locator('#chat').evaluate(e=>getComputedStyle(e).opacity),'1');
 assert.ok(await page.evaluate(()=>ProjectWar.presentation.audio.chat)>0);
 await page.waitForTimeout(3000);
 // A second message restarts the full notification lifetime.
 await page.keyboard.press('Enter');await page.fill('#chatInput','Second message');await page.keyboard.press('Enter');
 await page.waitForTimeout(3000);assert.equal(await page.locator('#chat').evaluate(e=>getComputedStyle(e).opacity),'1');
 await page.waitForTimeout(2800);assert.equal(await page.locator('#chat').evaluate(e=>getComputedStyle(e).visibility),'hidden');
 await page.keyboard.press('Enter');await page.keyboard.press('Escape');await page.waitForTimeout(400);
 assert.equal(await page.locator('#chat').evaluate(e=>getComputedStyle(e).visibility),'hidden');
 const size=await page.locator('.heat.meter.boost').evaluate(e=>({width:e.getBoundingClientRect().width,base:e.offsetWidth}));
 assert.equal(size.width,size.base*1.25);
 assert.deepEqual(errors,[]);console.log('PASS weapon mouse pass-through, Enter-only chat, message chime, renewed five-second display/fade, Escape and enlarged boost gauge');
} finally {await browser.close()}
