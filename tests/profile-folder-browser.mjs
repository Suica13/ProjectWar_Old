import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true}),page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('http://127.0.0.1:4174');await identify(page);
 await page.evaluate(async()=>{const dir=await(await navigator.storage.getDirectory()).getDirectoryHandle('profile-test',{create:true});window.showDirectoryPicker=async()=>dir;});
 await page.click('#shellSettings');await page.click('#profileDirectory');
 await page.waitForFunction(()=>document.getElementById('profileDirectory').textContent.includes('profile-test'));
 const profile=await page.evaluate(async()=>{const d=await(await navigator.storage.getDirectory()).getDirectoryHandle('profile-test');return JSON.parse(await(await(await d.getFileHandle('ProjectWar-profile.json')).getFile()).text());});assert.equal(profile.playerId,'TestPilot');
 await page.evaluate(()=>{localStorage.removeItem('projectwar-profile');localStorage.removeItem('projectwar-player-id');});
 await page.reload();await page.waitForFunction(()=>window.ProjectWar?.data&&!document.getElementById('launch').disabled);
 assert.equal(await page.locator('#playerIdentity').isVisible(),false);assert.equal(await page.locator('#pilotName').inputValue(),'TestPilot');
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('projectwar-profile')).unit),profile.unit);
 assert.deepEqual(errors,[]);console.log('PASS remembered folder, durable file read/write and restore without localStorage');
}finally{await browser.close();}
