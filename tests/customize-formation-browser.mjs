import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {identify,startOffline} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
 await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 assert.equal(await page.locator('[data-page="storage"]').count(),0);
 await page.click('[data-section="base"]');await page.click('[data-page="customize"]');
 assert.ok(await page.locator('#customizePanel').isVisible());
 assert.equal(await page.locator('.custom-unit-card').count(),7);
 assert.equal(await page.locator('#exportProfile,#importProfile,.custom-card-body strong').count(),0);
 await page.locator('#customUnitList').evaluate(e=>e.scrollTop=e.scrollHeight);
 const scroll=await page.locator('#customUnitList').evaluate(e=>e.scrollTop);
 await page.click('.custom-unit-card[data-unit="MS_14A"]');
 assert.equal(await page.locator('#customUnitList').evaluate(e=>e.scrollTop),scroll);
 assert.equal(await page.locator('#customName,#customCost').count(),0);
 assert.equal(await page.locator('#customUnitCapacity').textContent(),'7/20');
 await page.click('.custom-unit-card[data-unit="RGM_79"]');
 assert.equal(await page.locator('.custom-unit-card[data-unit="RGM_79"] .custom-card-id').textContent(),'\u5409\u59c6');
 const panels=await page.locator('.custom-armaments,.custom-parts').evaluateAll(es=>es.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,right:r.right,width:r.width}}));
 assert.equal(panels.length,2);assert.ok(Math.abs(panels[0].width-panels[1].width)<2);assert.ok(panels[0].right<=panels[1].x);

 assert.equal(await page.locator('#previewModel').textContent(),'\u5409\u59c6');
 assert.match(await page.locator('#previewEra').textContent(),/0079/);
 assert.equal(await page.locator('#previewCaption').count(),0);
 assert.equal(await page.locator('#previewShield svg,#previewType svg,#previewRole').count(),3);
 assert.equal(await page.locator('.armament-card:visible').count(),4);
 assert.deepEqual(await page.locator('.armament-slot').allTextContents(),['1','2','Q','E']);
 assert.equal(await page.locator('.armament-card>.armament-detail').count(),0);
 assert.equal(await page.locator('.armament-card h3').last().textContent(),'\u51b2\u649e');
 assert.match(await page.locator('.armament-card details small').last().textContent(),/\u884c\u52a8/);

 assert.ok(await page.locator('.armament-card').first().evaluate(e=>e.getBoundingClientRect().height<90));
 await page.locator('.armament-card summary').first().click();
 assert.ok(await page.locator('.armament-card details').first().evaluate(e=>e.open));
 await page.locator('.armament-card summary').first().click();
 await page.click('[data-armament="skills"]');assert.equal(await page.locator('.armament-card:visible').count(),0);
 await page.click('[data-armament="weapons"]');
 await page.screenshot({path:'tmp/verification/customization-workspace.png'});
 const positions=await page.evaluate(()=>{const rect=s=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom}};return [rect('.custom-unit-list-panel'),rect('.custom-armaments'),rect('.unit-stage'),rect('.unit-config')]});
 assert.ok(positions[0].right<=positions[2].x);assert.ok(positions[2].right<=positions[1].x);assert.ok(positions[2].right-positions[2].x<=440);assert.ok(positions[2].bottom<=positions[3].y);
 assert.deepEqual(await page.locator('.unit-info-tabs button').allTextContents(),['\u57fa\u7840','\u6027\u80fd','\u52a0\u6210']);
 assert.equal(await page.locator('.unit-radar text').count(),6);
 assert.deepEqual(await page.locator('.unit-radar text').evaluateAll(es=>es.map(e=>e.firstChild.textContent)),['\u8010\u4e45','\u673a\u52a8','\u653b\u51fb','\u7eed\u822a','\u9632\u5fa1','\u63a8\u8fdb']);
 assert.ok(await page.locator('.unit-radar tspan').evaluateAll(es=>es.every(e=>Number(e.textContent)>=0&&Number(e.textContent)<=100)));

 assert.ok(await page.locator('.unit-radar').isVisible());
 const tabLayout=await page.evaluate(()=>{const tabs=document.querySelector('.unit-info-tabs'),rect=tabs.getBoundingClientRect();return {width:rect.width,widths:[...tabs.children].map(e=>e.getBoundingClientRect().width),gap:rect.top-document.querySelector('.unit-config>.custom-panel-title').getBoundingClientRect().bottom,bodyGap:document.querySelector('.unit-info-body').getBoundingClientRect().top-rect.bottom}});
 assert.ok(Math.max(...tabLayout.widths)-Math.min(...tabLayout.widths)<1);assert.ok(Math.abs(tabLayout.widths.reduce((a,b)=>a+b,0)+10-tabLayout.width)<2);assert.ok(tabLayout.gap<=6&&tabLayout.bodyGap<=6);

 await page.locator('.unit-info-tabs button').nth(1).click();
 assert.ok(await page.locator('.unit-info-body>.custom-performance').first().isVisible());
 assert.ok(await page.locator('.unit-info-body>.custom-performance').first().locator('em').count()>10);

 const infoLayout=await page.evaluate(()=>{const body=document.querySelector('.unit-info-body'),tabs=document.querySelector('.unit-info-tabs');const y=tabs.getBoundingClientRect().y;body.scrollTop=200;return {y,after:tabs.getBoundingClientRect().y,top:body.getBoundingClientRect().top,bottom:tabs.getBoundingClientRect().bottom,scroll:body.scrollTop,overflow:getComputedStyle(body.parentElement).overflowY}});
 assert.equal(infoLayout.y,infoLayout.after);assert.ok(infoLayout.top>=infoLayout.bottom);assert.ok(infoLayout.scroll>0);assert.equal(infoLayout.overflow,'hidden');
 assert.ok(!(await page.locator('.unit-info-body>.custom-performance').first().textContent()).match(/\u547d\u4e2d|\u673a\u52a8|\u7ed3\u6784|\u6297\u6027|\u51cf\u4f24/));
 await page.screenshot({path:'tmp/verification/customization-performance.png'});
 await page.locator('.unit-info-tabs button').nth(2).click();
 assert.ok(await page.locator('.unit-bonuses').isVisible());
 assert.equal(await page.locator('.unit-bonuses em').count(),19);
 assert.deepEqual(await page.locator('[data-adaptability]>span').allTextContents(),['\u5730\u9762','\u5b87\u5b99','\u6c34\u4e2d','\u7a7a\u4e2d','\u5927\u6c14\u5c42']);
 await page.locator('.unit-info-tabs button').first().click();
 await page.evaluate(()=>{const p=JSON.parse(localStorage.getItem('projectwar-profile'));p.inventory.RGM_79=4;localStorage.setItem('projectwar-profile',JSON.stringify(p));});await page.reload();await identify(page);await page.click('[data-section="base"]');
 await page.click('[data-page="formation"]');
 assert.equal(await page.locator('.formation-unit').count(),0);
 for(let i=0;i<4;i++) {await page.locator('.formation-switch').nth(i).click();await page.click('#formationPickerCards [data-unit="RGM_79"]');}
 await page.locator('.formation-customize').nth(1).click();
 assert.match(await page.locator('#customTarget').textContent(),/MS 02/);
 await page.selectOption('#weaponKit','bazooka');
 await page.screenshot({path:'tmp/verification/customize-secondary-panel.png'});
 await page.click('#closeCustomize');
 await page.locator('.formation-customize').nth(2).click();await page.selectOption('#weaponKit','machine_gun');await page.keyboard.press('Escape');
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('projectwar-profile')));
 assert.deepEqual(saved.formation,Array(4).fill('RGM_79'));
 assert.deepEqual(saved.formationKits,['beam_spray','bazooka','machine_gun','beam_spray']);
 await page.screenshot({path:'tmp/verification/duplicate-formation.png'});
 await page.reload();await identify(page);await page.click('[data-section="base"]');await page.click('[data-page="formation"]');
 assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('projectwar-profile')).formation),Array(4).fill('RGM_79'));
 await page.locator('.formation-switch').first().click();await page.screenshot({path:'tmp/verification/formation-switch-list.png'});await page.keyboard.press('Escape');
 await startOffline(page,0);
 assert.equal(await page.locator('#sortieCards [data-unit="RGM_79"]').count(),4);
 await page.click('#sortieCards [data-formation-slot="1"]');await page.click('#confirmDeployment');
 await page.waitForFunction(()=>ProjectWar.state.actors.find(a=>a.id===ProjectWar.playerId)?.kit==='bazooka');
 await page.evaluate(()=>{
  const p=JSON.parse(localStorage.getItem('projectwar-profile'));
  p.inventory.RGM_79=1;
  p.unitPilots={RGM_79:{name:'Pilot test',portrait:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9ZkAAAAASUVORK5CYII='}};
  localStorage.setItem('projectwar-profile',JSON.stringify(p));
 });
 await page.reload();await identify(page);await page.click('[data-section="base"]');await page.click('[data-page="customize"]');
 assert.equal(await page.locator('.custom-card-pilot').count(),1);
 const pilot=await page.locator('.custom-card-pilot').evaluate(e=>{const a=e.getBoundingClientRect(),b=e.parentElement.getBoundingClientRect();return {right:a.right,bottom:a.bottom,frameRight:b.right,frameBottom:b.bottom}});
 assert.ok(Math.abs(pilot.right-pilot.frameRight)<10&&Math.abs(pilot.bottom-pilot.frameBottom)<10);
 assert.deepEqual(errors,[]);console.log('PASS secondary customization, duplicate slots, independent saved kits, reload persistence and sortie selection');
}finally{await browser.close()}
