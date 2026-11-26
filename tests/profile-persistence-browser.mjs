import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {identify} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const p=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
p.on('pageerror',e=>errors.push(e.message));
const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('projectwar-profile')));
const formation=async()=>{await p.click('[data-section="base"]');await p.click('[data-page="formation"]')};
try{
 await p.goto('file:///F:/ProjectWar/client.html');await identify(p);await formation();
 for(const [id,kit] of [['RX_77_2','kit_4'],['RX_78_1','beam_rifle'],['RGM_79','bazooka']]){
  await p.locator('.formation-switch').first().click();await p.click(`#formationPickerCards [data-unit="${id}"]`);
  await p.locator('.formation-kit').first().selectOption(kit);
  let profile=await saved();assert.equal(profile.formation[0],id);assert.equal(profile.formationKits[0],kit);
  await p.reload();await identify(p);await formation();assert.equal(await p.locator('.formation-card').first().getAttribute('data-unit'),id);assert.equal(await p.locator('.formation-kit').first().inputValue(),kit);
  await p.click('[data-page="customize"]');await p.click(`#customUnitList [data-unit="${id}"]`);assert.equal(await p.locator('#weaponKit').inputValue(),kit);
  const next=await p.locator('#weaponKit option').first().getAttribute('value');await p.selectOption('#weaponKit',next);
  profile=await saved();assert.equal(profile.formationKits[0],next);assert.equal(profile.loadouts[id],next);
  await p.reload();await identify(p);await formation();assert.equal(await p.locator('.formation-kit').first().inputValue(),next);
 }
 assert.deepEqual(errors,[]);console.log('PASS replacement, formation kit, unit-page kit synchronization and reload persistence for Guncannon/prototype/GM');
}finally{await browser.close()}
