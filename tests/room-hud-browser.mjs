import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {identify} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{
 for(const map of ['PVP_HK_01']){
  const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.stack));
  await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
  await page.click('#openBattle');await page.click('#createOfflineRoom');await page.click('#confirmCreateRoom');
  await page.click('[data-join-team="1"]');assert.ok(await page.locator('[data-join-team="1"]').isDisabled());
  await page.click('[data-join-team="0"]');
  for(let i=0;i<4;i++)await page.click('#addAllyAI');for(let i=0;i<5;i++)await page.click('#addEnemyAI');
  assert.equal(await page.locator('.room-player').count(),10);
  const heights=await page.locator('.team-slot').evaluateAll(es=>es.map(e=>e.getBoundingClientRect().height));assert.equal(heights[0],heights[1]);
  assert.ok(await page.locator(".team-members").first().evaluate(e=>e.scrollHeight>e.clientHeight));
  assert.ok(await page.locator('#addAllyAI').isDisabled());assert.ok(await page.locator('#addEnemyAI').isDisabled());
  for(const name of await page.locator('.room-player strong').allTextContents())if(name.startsWith('AI-'))assert.match(name,/^AI-Normal\[[A-Z][0-9]{2}\]$/);
  await page.screenshot({path:'tmp/verification/room-teams-'+map+'.png'});
  await page.click('#sortie');await page.click('#confirmDeployment');
  await page.waitForFunction(()=>ProjectWar.state?.actors.length===10);
  const actor=await page.evaluate(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId));assert.equal(actor.team,0);
  assert.equal(await page.locator('.weapons [data-slot]:visible').count(),1);
  assert.equal(await page.locator('.weapons .weapon-heading').count(),0);
  assert.ok(await page.locator('#secondaryButton kbd').evaluate(e=>parseFloat(getComputedStyle(e).fontSize)===17&&e.getBoundingClientRect().width===32));

  assert.equal(await page.locator('#shieldBar,#dpBar,#enText,.boost label').count(),0);
  assert.ok(await page.locator('#hpBar').evaluate(e=>e.parentElement.getBoundingClientRect().height>=16));
  assert.ok(await page.locator('#weaponEnergyBar').evaluate(e=>e.parentElement.getBoundingClientRect().height>=16));
  assert.ok(await page.locator('.heat.meter.boost').evaluate(e=>e.classList.contains('faded')));
  await page.keyboard.down('d');await page.keyboard.down('Shift');
  await page.waitForFunction(()=>!document.querySelector('.heat.meter.boost').classList.contains('faded'));
  await page.keyboard.up('Shift');await page.keyboard.up('d');
  await page.waitForFunction(()=>{const a=ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId);return a&&!a.boosting&&a.heat>0&&!document.querySelector('.heat.meter.boost').classList.contains('faded')});
  await page.waitForFunction(()=>document.querySelector('.heat.meter.boost').classList.contains('faded'),{},{timeout:10000});


  await page.keyboard.press('Digit1');await page.waitForFunction(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId)?.slot===0);
  await page.keyboard.press('Digit5');await page.waitForTimeout(150);assert.equal(await page.evaluate(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId).slot),0);
  await page.keyboard.press('Digit2');await page.waitForFunction(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId)?.slot!==0);
  await page.screenshot({path:'tmp/verification/map-battle-'+map+'.png'});
  assert.deepEqual(errors,[]);await page.close();console.log('PASS room/map/HUD '+map);
 }
}finally{await browser.close()}
