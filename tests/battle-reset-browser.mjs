import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {identify,startOffline} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
 await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 await page.evaluate(async()=>{const {World}=await import('projectwar/simulation.js');const step=World.prototype.step;World.prototype.step=function(dt){window.world=this;return step.call(this,dt)}});
 await startOffline(page,0);await page.waitForFunction(()=>window.world);
 await page.evaluate(()=>{world.match.introElapsed=17;world.match.gauge[1]=0;world.finishMatch();world.match.endElapsed=6;});
 await page.waitForFunction(()=>!document.querySelector('#resultsOverlay').hidden);
 assert.ok(await page.locator('#resultTeams').textContent());
 await page.click('#returnLobby');
 const cleared=await page.evaluate(()=>({notice:document.querySelector('#notice').textContent,cutin:document.querySelector('#resultCutin strong').textContent,rows:document.querySelector('#resultsOverlay tbody').children.length,hud:document.querySelector('#viewport').classList.contains('battle-hud-ready')}));
 assert.deepEqual(cleared,{notice:'',cutin:'',rows:0,hud:false});
 const next=await page.evaluate(()=>{window.oldWorld=world;document.querySelector('#sortie').click();return {pixel:[...document.querySelector('#game').getContext('2d').getImageData(960,540,1,1).data],notice:document.querySelector('#notice').textContent,hud:document.querySelector('#viewport').classList.contains('battle-hud-ready')}});
 assert.deepEqual(next,{pixel:[0,0,0,255],notice:'',hud:false});
 await page.waitForFunction(()=>world!==oldWorld&&ProjectWar.state?.match.phase==='selection');
 assert.equal(await page.locator('#resultCutin strong').textContent(),'');
 assert.equal(await page.locator('#resultsOverlay').isVisible(),false);
 assert.equal(await page.locator('#connection,#status,#target,#unitHudName,footer').count(),0);
 await page.screenshot({path:'tmp/verification/fresh-second-match.png'});
 assert.deepEqual(errors,[]);console.log('PASS consecutive matches: clean result UI, black initial canvas, fresh selection state and no legacy HUD');
} finally {await browser.close()}
