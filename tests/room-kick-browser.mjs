import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {identify} from './browser-helpers.mjs';
const child=spawn(process.execPath,['server.js'],{env:{...process.env,PORT:'0'}});let browser;
try{
 const [out]=await once(child.stdout,'data'),port=String(out).match(/:(\d+)/)[1];
 browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 const pages=[];const errors=[];
 for(let i=0;i<2;i++){
  const page=await browser.newPage({viewport:{width:1920,height:1080}});pages.push(page);page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{const Native=WebSocket;window.WebSocket=class extends Native{constructor(...args){super(...args);window.testSocket=this;}}});
  await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
  await page.evaluate(port=>{document.getElementById('serverAddress').value='ws://127.0.0.1:'+port+'/ws';document.getElementById('launch').click()},port);
  await page.waitForFunction(()=>ProjectWar.playerId);
  await page.evaluate(i=>testSocket.send(JSON.stringify({type:'join',room:'KickUI',create:i===0,name:i?'Guest':'Host',loadout:{unit:'RGM_79',kit:'beam_spray'}})),i);
 }
 const [host,guest]=pages;
 await host.locator('[data-kick-player]').waitFor();assert.equal(await guest.locator('[data-kick-player]').count(),0);
 await host.locator('[data-kick-player]').click();
 await guest.waitForFunction(()=>document.getElementById('roomPanel').hidden&&document.getElementById('menuNotice').textContent.includes('\u79fb\u51fa'));
 await host.waitForFunction(()=>!document.querySelector('[data-kick-player]'));
 assert.equal(await guest.evaluate(()=>testSocket.readyState),1);assert.deepEqual(errors,[]);
 console.log('PASS host kick button, guest permission, lobby return and retained connection');
}finally{await browser?.close();child.kill();}
