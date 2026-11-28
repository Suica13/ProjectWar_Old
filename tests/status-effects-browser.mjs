import {chromium} from 'playwright';import assert from 'node:assert/strict';import {identify} from './browser-helpers.mjs';
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const page=await browser.newPage({viewport:{width:1200,height:800}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
await page.evaluate(async()=>{
 const {World}=await import('projectwar/simulation.js'),{loadImages,drawActor}=await import('projectwar/skeleton.js'),{loadEffects,CombatEffects,drawProjectile}=await import('projectwar/effects.js'),{unitData}=await import('projectwar/catalog.js');
 const data=ProjectWar.data,images=await loadImages(data),fx=await loadEffects(data),world=new World(data,false);
 const canvas=document.createElement('canvas');canvas.width=1200;canvas.height=800;canvas.style='position:fixed;inset:0;z-index:999999';document.body.append(canvas);const ctx=canvas.getContext('2d');ctx.fillStyle='#263239';ctx.fillRect(0,0,1200,800);
 const a=world.add('flame',false,250,230);world.equip(a,{unit:'RTX_440'});a.angle=0;const m=unitData(data,a),slot=m.weapons.findIndex(w=>w.flame);a.ammo[slot]=5;a.secondaryRemaining=1;world.emit(a,slot,true);const p=world.projectiles[0];p.life-=.2;
 const b=world.add('burning',false,600,230);b.burnUntil=10;b.stun='stun';b.stunUntil=5;
 const c=world.add('overboost',false,350,590);world.equip(c,{unit:'EMS_10_1'});c.systemId=unitData(data,c).unit.abilities.find(s=>s.type==='overboost').id;c.systemStartedAt=0;c.boosting=true;c.boostAge=1;c.angle=-Math.PI/2;
 const actors=[a,b,c],effects=new CombatEffects(data,fx);effects.drawGround(ctx,actors,.2);for(const actor of actors)drawActor(ctx,data,images,actor,.2);drawProjectile(ctx,data,fx,p);effects.draw(ctx,actors,.2,null,false);
 window.statusPreview={flame:!!p.flame,assets:['Burned_1','Stun_1','Flamethrower_Fire_1'].every(id=>!!data.effects[id])};
});assert.deepEqual(await page.evaluate(()=>statusPreview),{flame:true,assets:true});await page.screenshot({path:'tmp/verification/status-effects.png'});assert.deepEqual(errors,[]);console.log('PASS native flame, burning, STUN and red overboost browser rendering');
}finally{await browser.close();}
