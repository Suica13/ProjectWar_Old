import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});const page=await browser.newPage({viewport:{width:1920,height:1080}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
try{await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 const result=await page.evaluate(async()=>{
 const {loadImages,drawActor}=await import('projectwar/skeleton.js'),{World}=await import('projectwar/simulation.js'),{resolveWeaponTemplates}=await import('projectwar/weapon-templates.js');
 const a=resolveWeaponTemplates(structuredClone(ProjectWarPack.editor.armory));const canvas=document.createElement('canvas');canvas.width=1920;canvas.height=1080;canvas.style='position:fixed;inset:0;z-index:999999;background:#17222b';document.body.append(canvas);const ctx=canvas.getContext('2d');
 const ids=['EF_90mmMG_L','EF_90mmMG_L_Lv2','EF_HypeBazooka_Double','EF_HypeBazooka_Double_Lv2','ZN_120mmMG_L','EF_GroundTypeBeamRifle_LateType'];let n=0;
 for(const id of ids){const e=a.weapons[id],model=structuredClone(ProjectWar.data);model.roster={};model.weapons[1]=e.weapon;model.kitMelee={};model.unit.layers=model.unit.layers.filter(l=>!l.visibleWhen?.heldWeapon&&!l.name.startsWith('Body_Heat'));model.unit.layers.push(...e.presentation.layers);Object.assign(model.animations,e.presentation.animations);for(const [k,v]of Object.entries(e.presentation.textures))model.unit.materials.textures[k]='@/'+v;
 const images=await loadImages(model),world=new World(model,false),actor=world.add('preview',false,0,0);actor.slot=1;actor.lastShot[1]=0;actor.angle=Math.PI/2;
 for(const [i,clip]of (e.weapon.shotClips||[e.weapon.clip]).entries()){actor.x=160+(n%6)*310;actor.y=180+Math.floor(n/6)*300;actor.primaryBarrel=i;actor.clip=clip;actor.clipStart=0;actor.attack=null;drawActor(ctx,model,images,actor,1.8,2.6);ctx.fillStyle='white';ctx.font='16px sans-serif';ctx.fillText(id,actor.x-140,actor.y+110);ctx.fillText('Stage '+(i+1),actor.x-140,actor.y+132);n++;}}
 return n;
 });assert.ok(result>=8);await page.screenshot({path:'tmp/verification/ranged-library.png'});assert.deepEqual(errors,[]);console.log('PASS ranged library browser poses',result);
}finally{await browser.close();}
