import {chromium} from 'playwright';import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';import fs from 'node:fs';import assert from 'node:assert/strict';import {identify} from './browser-helpers.mjs';
const config=readArmory(),c=config.units.RGM_79;
c.allowedWeapons.push('ZN_HeatHawk_A','ZN_120mmMG');c.handheldSlots[0]='ZN_HeatHawk_A';c.handheldSlots[1]='ZN_120mmMG';
const data=compileArmaments(JSON.parse(fs.readFileSync('public/assets/rgm79.json')),config);
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true}),page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 const result=await page.evaluate(async data=>{
  const {loadImages,drawActor,muzzlePosition}=await import('projectwar/skeleton.js'),{World}=await import('projectwar/simulation.js');
  const images=await loadImages(data),w=new World(data,false),a=w.add('cross',false,700,500,'RGM_79');a.kit='beam_spray';a.angle=-Math.PI/2;a.slot=1;a.input.slot=1;
  const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;canvas.style.cssText='position:fixed;inset:0;width:100vw;height:100vh;z-index:10000;background:#123';document.body.append(canvas);const ctx=canvas.getContext('2d');
  drawActor(ctx,data,images,{...a,preview:true},0,4);const muzzle=muzzlePosition(data,a,1,0);
  a.slot=0;a.x=1200;w.input(a.id,{slot:0,fire:true});for(let i=0;i<15;i++)w.step(1/60);drawActor(ctx,data,images,a,w.time,4);
  return {loaded:Object.keys(images.units.RGM_79).filter(k=>k.startsWith('Armory_')).length,muzzle,axe:data.weapons[0].id,gun:data.weapons[1].id};
 },data);
 assert.ok(result.loaded>=2);assert.ok(Number.isFinite(result.muzzle.x));assert.equal(result.axe,'ZN_HeatHawk_A');assert.equal(result.gun,'ZN_120mmMG');assert.deepEqual(errors,[]);
 await page.screenshot({path:'tmp/verification/armory-gm-zaku-weapons.png'});console.log('PASS browser loads shared textures and renders GM holding Zaku machine gun and attacking with heat hawk');
}finally{await browser.close()}
