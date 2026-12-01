import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {identify} from './browser-helpers.mjs';
const server=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});
const [log]=await once(server.stdout,'data'),port=String(log).match(/:(\d+)/)[1];
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{
 for(const touch of [false,true]){
  const page=await browser.newPage({viewport:touch?{width:900,height:650}:{width:1280,height:800},hasTouch:touch});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+port);await identify(page);
  const press=locator=>touch?locator.tap():locator.click();
  await press(page.locator('[data-section="base"]'));await press(page.locator('[data-page="formation"]'));
  for(const panel of ['#formationInventory','#encyclopediaPanel']){
   if(panel==='#encyclopediaPanel')await press(page.locator('[data-section="catalog"]'));
   const picker=page.locator(panel+' .faction-picker');
   const colors=await picker.evaluate(e=>{const adjacent=e.parentElement.querySelector('select:not([hidden])'),a=getComputedStyle(e),b=getComputedStyle(adjacent);return [a.backgroundColor,b.backgroundColor,a.borderTopColor,b.borderTopColor,a.color,b.color]});
   assert.equal(colors[0],colors[1]);assert.equal(colors[2],colors[3]);assert.equal(colors[4],colors[5]);
   for(const value of ['rebellion','ZEON','order','EFSF','']){
    await press(picker.locator('summary'));await press(picker.locator(`[data-faction="${value}"]`));
    assert.equal(await picker.locator('select').inputValue(),value);assert.equal(await picker.evaluate(e=>e.open),false);
    assert.equal(await picker.locator(`[data-faction="${value}"]`).getAttribute('aria-pressed'),'true');
   }
   if(!touch){await picker.locator('summary').click();await page.keyboard.press('Tab');await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');assert.equal(await picker.evaluate(e=>e.open),false);await picker.locator('summary').click();await page.keyboard.press('Escape');assert.equal(await picker.evaluate(e=>e.open),false);}
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('PASS real mouse/touch faction selection, keyboard closing, and matching filter colors in formation and encyclopedia');
}finally{await browser.close();server.kill();await once(server,'exit');}
