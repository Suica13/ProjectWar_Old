import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {startOffline} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try {
 const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('file:///F:/ProjectWar/client.html');await startOffline(page,0);await page.click('#confirmDeployment');
 for(const wheel of [3000,-3000,3000]) {
  await page.mouse.move(960,540);await page.mouse.wheel(0,wheel);await page.waitForTimeout(100);
  for(const [x,y] of [[1,1],[1919,1],[1919,1079],[1,1079],[1,540],[1919,540],[960,1],[960,1079]]) {
   await page.mouse.move(x,y);await page.waitForTimeout(180);
   const c=await page.evaluate(()=>ProjectWar.camera.cursor);
   assert.ok(Math.abs(c.x-x)<1&&Math.abs(c.y-y)<1,JSON.stringify({x,y,c}));
  }
 }
 assert.deepEqual(errors,[]);console.log('PASS mouse and reticle align at all four edges and corners at both zoom limits while camera pans');
}finally{await browser.close()}
