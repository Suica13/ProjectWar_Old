import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true}),page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 const result=await page.evaluate(async()=>{
  const {loadImages,drawActor}=await import('projectwar/skeleton.js'),{World}=await import('projectwar/simulation.js'),{unitData,UNIT_IDS}=await import('projectwar/catalog.js');
  const data=ProjectWar.data,images=await loadImages(data),world=new World(data,false),canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;const ctx=canvas.getContext('2d');let stages=0,kits=0;const templates=new Set();
  for(const id of UNIT_IDS)for(const kit of unitData(data,id).unit.weaponKits){const a=world.add('preview',false,960,540,id);world.equip(a,{unit:id,kit:kit.id});const model=unitData(data,a);a.slot=0;a.angle=Math.PI/2;a.clipStart=0;
   for(const [index,combo]of model.weapons[0].combos.entries()){a.comboIndex=index;a.attack={slot:0,comboIndex:index,hitStart:combo.hitStart,hitEnd:combo.hitEnd,duration:combo.animationDuration};a.clip=combo.clip;drawActor(ctx,data,images,a,combo.hitStart+.05,2.6);stages++;if(model.weapons[0].template)templates.add(model.weapons[0].template);}
   kits++;
  }
  return{stages,kits,templates:templates.size};
 });
 console.log(JSON.stringify(result));assert.ok(result.stages>=result.kits);assert.ok(result.kits>=64);assert.equal(result.templates,9);assert.deepEqual(errors,[]);console.log('PASS browser native weapon rendering',JSON.stringify(result));
}finally{await browser.close();}
