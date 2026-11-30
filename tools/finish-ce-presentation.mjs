import fs from 'node:fs';import path from 'node:path';const r=p=>JSON.parse(fs.readFileSync(p)),save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n'),root='data/armaments';const report=r('data/ce-melee-audit.json');
for(const id of r(root+'/ce71-t1-import.json').units){const p=root+'/profiles/'+id+'.json',profile=r(p);for(const key of report.repaired){const e=r(root+'/weapons/'+key+'.json');if(e.mountType!=='handheld'||!e.presentation.layers.some(l=>profile.layers.some(x=>x.name===l.name)))continue;if(!Object.values(profile.originalSlots).includes(key)){let slot=0;while(profile.originalSlots[slot])slot++;profile.originalSlots[slot]=key;}}save(p,profile);}
const p=root+'/units/GAT_X105_S.json',c=r(p),key='OMNI_GAT_X105_AntiShipSword_BF_B';delete c.fixedSlots[0];c.handheldSlots[0]=key;for(const rows of Object.values(c.kitEquipment))rows.find(r=>r.role==='primary'&&r.order===1).key=key;save(p,c);
const mod='E:/RustedWarfare_Reunion/mods/units/GW_BattleUniverse_DLC_SEED/Resource/Image/Bullet/Sp/';
for(const [id,texture,scale]of [['OMNI_GAT_X105_S_RocketAnchor','OMNI_GAT_X105_S_RocketAnchor.png',.6],['OMNI_GAT_X207_RocketAnchor','OMNI_PiercerLock_2_NoPS.png',.6],['OMNI_GAT_X105_S_ThrowBoomerang','EF_BeamSaber_Throw_Bot.png',.5]]){
 const p=root+'/weapons/'+id+'.json',e=r(p),w=e.weapon,boomerang=id.includes('Boomerang');fs.copyFileSync(mod+texture,'public/assets/projectiles/'+texture);
 delete w.combos;w.template=boomerang?'projectile_melee':'tether_melee';w.meleeEffects=[];w.explicitLifetime=true;w.projectile={texture:'../../projectiles/'+texture,scale,rotation:0};w.tuning={...w.tuning,range:boomerang?1200:300,speed:boomerang?600:1500,lifetime:boomerang?2:.2,windup:boomerang?.35:.5};w.fireMode='semi';w.burst={count:1,interval:0,cooldown:w.tuning.interval};
 if(boomerang){w.projectile.frames=3;w.projectile.frameFps=15;w.projectile.spinDegreesPerSecond=900;w.energyCost=55;w.energyMode='free';}
 else{w.projectile.tether={mount:{bone:'LeftArm',offset:{x:-1,y:6}},color:'#4b5359',width:2,hold:.25,retract:.35};w.muzzle={bone:'LeftArm',offset:{x:-1,y:6}};}
 if(id.includes('X207')){fs.copyFileSync(mod+'OMNI_PiercerLock_2_PS.png','public/assets/projectiles/OMNI_PiercerLock_2_PS.png');w.projectile.phaseTexture='../../projectiles/OMNI_PiercerLock_2_PS.png';}
 save(p,e);
}
