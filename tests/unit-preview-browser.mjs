import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true}),page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
const result=await page.evaluate(async()=>{
 const {BaseUI}=await import('projectwar/base-ui.js'),{loadImages,visible}=await import('projectwar/skeleton.js'),{previewActor}=await import('projectwar/unit-preview.js'),{unitData}=await import('projectwar/catalog.js');
 const data=ProjectWar.data,images=await loadImages(data),base=Object.create(BaseUI.prototype);Object.assign(base,{data,images,profile:{unit:'RGM_79',kit:'beam_spray',loadouts:{}}});let count=0;const sampled=[];
 for(const model of [data,...Object.values(data.roster)])for(const kit of model.unit.weaponKits){const canvas=document.createElement('canvas');canvas.width=320;canvas.height=250;base.draw(canvas,0,4,model.unit.id,kit.id);const a=previewActor(data,base.profile,model.unit.id,kit.id),m=unitData(data,a),w=m.weapons[a.slot];if(canvas.dataset.previewWeapon!==w.id)throw Error('Wrong preview '+model.unit.id+'/'+kit.id);
 const img=images.units?.[model.unit.id]||images;for(const layer of m.unit.layers.filter(l=>visible(l,a,m,0))){if(!img[layer.texture]?.naturalWidth)throw Error('Missing image '+model.unit.id+'/'+layer.texture);}
 if(['RGM_79','MS_06F','RGM_79_G','MS_14A'].includes(model.unit.id)&&sampled.length<18){const tile=document.createElement('div');tile.append(canvas);const label=document.createElement('div');label.textContent=model.unit.name+' / '+w.name;tile.append(label);sampled.push(tile);}count++;}
 const grid=document.createElement('div');grid.style='position:fixed;inset:0;z-index:999999;background:#17222b;color:white;display:grid;grid-template-columns:repeat(6,320px);grid-auto-rows:300px;overflow:auto';grid.append(...sampled);document.body.append(grid);return count;
});assert.ok(result>=142);assert.deepEqual(errors,[]);await page.screenshot({path:'tmp/verification/unit-preview-all-weapons.png'});console.log('PASS all kit previews and loaded textures',result);
}finally{await browser.close();}
