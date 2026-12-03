import assert from 'node:assert/strict';
import fs from 'node:fs';import path from 'node:path';import {_electron} from 'playwright';
import {identify,startOffline} from './browser-helpers.mjs';
const version=JSON.parse(fs.readFileSync('package.json','utf8')).version;
const env={...process.env,PROJECTWAR_TEST_PROFILE:path.resolve('tmp/verification/desktop-'+Date.now()),PROJECTWAR_TEST_HEADLESS:'1'};delete env.ELECTRON_RUN_AS_NODE;
const app=await _electron.launch({executablePath:path.resolve('build/v'+version+'/ProjectWar-win32-x64/ProjectWar.exe'),env,timeout:60000});
try{const page=await app.firstWindow(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{get:()=>false});document.dispatchEvent(new Event('visibilitychange'));});
 await identify(page);assert.equal(await app.evaluate(({app})=>app.getVersion()),version);assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isVisible()),false);
 await startOffline(page,1);await page.waitForFunction(()=>ProjectWar.graphics.simulationThread==='worker',null,{timeout:60000});await page.waitForFunction(()=>ProjectWar.state?.match.phase==='active',null,{timeout:60000});
 const before=await page.evaluate(()=>{const a=ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId);return {x:a.x,y:a.y,t:ProjectWar.state.time};});
 await page.locator('#viewport').hover();await page.keyboard.down('KeyD');await page.mouse.down();await page.waitForTimeout(1200);await page.mouse.up();await page.keyboard.up('KeyD');
 const after=await page.evaluate(()=>{const a=ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId);return {x:a.x,y:a.y,lastShot:a.lastShot,graphics:ProjectWar.graphics};});
 assert.ok(Math.hypot(after.x-before.x,after.y-before.y)>10,JSON.stringify({before,after}));assert.ok(Object.values(after.lastShot).some(t=>t>=before.t));assert.equal(after.graphics.backend,'webgl');assert.deepEqual(errors,[]);
 fs.mkdirSync('tmp/verification',{recursive:true});await page.screenshot({path:'tmp/verification/release-desktop-'+version+'.png'});console.log({version,hidden:true,worker:true,moved:true,fired:true,errors});
}finally{await app.close();}
