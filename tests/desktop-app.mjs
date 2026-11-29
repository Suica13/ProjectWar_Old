import {_electron as electron} from 'playwright';
import assert from 'node:assert/strict';
import path from 'node:path';import fs from 'node:fs';
const version=JSON.parse(fs.readFileSync('package.json')).version;
import {identify,startOffline} from './browser-helpers.mjs';
const profile=path.resolve('tmp/desktop-smoke-profile');
delete process.env.ELECTRON_RUN_AS_NODE;
const options={executablePath:path.resolve('build/v'+version+'/ProjectWar-win32-x64/ProjectWar.exe'),args:[],env:{...process.env,PROJECTWAR_TEST_PROFILE:profile}};
let app=await electron.launch(options);
try{
 let page=await app.firstWindow();const errors=[];page.on('pageerror',e=>errors.push(e.message));await identify(page);
 assert.equal(await page.evaluate(()=>typeof window.require),'undefined');
 assert.equal(await page.evaluate(()=>document.querySelector('meta[name="application-version"]').content),version);
 assert.equal(await page.locator('#openTraining').isVisible(),false);
 await page.evaluate(()=>localStorage.setItem('desktop-persistence-test','retained'));
 await startOffline(page,1);await page.waitForFunction(()=>ProjectWar.state?.match.phase==='active',null,{timeout:60000});
 await page.keyboard.down('KeyD');await page.waitForTimeout(250);await page.keyboard.up('KeyD');
 await page.waitForFunction(()=>ProjectWar.graphics.quads>10);assert.equal(await page.evaluate(()=>ProjectWar.graphics.backend),'webgl');
 console.log('Desktop WebGL',await page.evaluate(()=>ProjectWar.graphics));
 await page.screenshot({path:'tmp/verification/desktop-app.png'});assert.deepEqual(errors,[]);
 await app.close();app=await electron.launch(options);page=await app.firstWindow();await identify(page);assert.equal(await page.evaluate(()=>localStorage.getItem('desktop-persistence-test')),'retained');
 console.log('PASS Electron launch, release gating, offline battle, WebGL, isolated renderer and persistent storage');
}finally{await app.close();}



