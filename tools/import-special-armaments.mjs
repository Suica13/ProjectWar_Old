import fs from 'node:fs';import path from 'node:path';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),save=(p,x)=>fs.writeFileSync(p,JSON.stringify(x,null,2)+'\n'),root='F:/ProjectGreed/assets',defs=read(root+'/weapons.json').definitions,fx=read(root+'/effects/effects.json'),runtime=read('public/assets/rgm79.json'),abilities=read('data/unit-abilities.json');
const merge=(a,b)=>{const o=structuredClone(a||{});for(const[k,v]of Object.entries(b||{}))o[k]=v&&typeof v==='object'&&!Array.isArray(v)?merge(o[k],v):v;return o;};
const resolve=(u,id)=>{const r=u.weapons[id],w=merge(defs[r.ref],r.overrides);for(const k of r.remove||[])delete w[k];return {...w,id};};
const copy=(src,dst)=>{fs.mkdirSync(path.dirname('public/assets/'+dst),{recursive:true});fs.copyFileSync(src,'public/assets/'+dst);};
for(const file of ['Grenade_2.png','Mortar_1.png'])copy(root+'/ui/weapon-icons/'+file,'ui/weapon-icons/'+file);
const entries=Object.fromEntries(fs.readdirSync('data/armaments/weapons').map(f=>[f.slice(0,-5),read('data/armaments/weapons/'+f)]));
for(const file of fs.readdirSync('data/armaments/units')){
 const id=file.slice(0,-5),c=read('data/armaments/units/'+file),p=read('data/armaments/profiles/'+file),u=read(root+'/units/'+id+'/unit.json');c.kitSecondarySlots??={};
 const tf=abilities.units[id]?.find(a=>a.type==='transform'),form=tf&&read(root+'/units/'+tf.form.id+'/unit.json');
 const findSlot=wid=>Object.entries({...c.handheldSlots,...c.fixedSlots}).find(([,key])=>entries[key].weapon.id===wid)?.[0];
 for(const source of [u,...(form?[form]:[])])for(const wid of Object.keys(source.weapons)){
  const w=resolve(source,wid);if(w.availability?.mergedInto||/_Fake$/.test(wid)||w.type==='melee')continue;
  const special=w.slot==='skill'&&w.projectile;
  if(findSlot(wid)==null&&!(special||/ChestMS_Line/.test(wid)||source===form))continue;
  let slot=findSlot(wid);
  if(slot==null){
   slot=String(Math.max(...Object.keys({...c.handheldSlots,...c.fixedSlots}).map(Number))+1);
   const key=wid+'@'+id+'__native',template=Object.values(entries).find(e=>e.weapon.category===w.category&&e.weapon.projectile)||entries.Common_Mortar;
   const gun={...structuredClone(template.weapon),...w,tuning:{...template.weapon.tuning},disabled:false};delete gun.combos;delete gun.availability;delete gun.balanceStatus;
   gun.damageComponents=w.damageComponents||template.weapon.damageComponents;gun.damagePerShot=Object.values(gun.damageComponents).reduce((a,b)=>a+b,0);
   gun.projectile={...w.projectile,trail:structuredClone(template.weapon.projectile?.trail)};gun.muzzle=w.muzzle||{bone:'Body',offset:{x:0,y:0}};
   const handheld=(!!w.changeHeldWeapon||w.category==='sniper')&&w.category!=='mortar',layers=handheld?source.layers.filter(l=>l.texture&&source.layers.some(n=>(n.name===w.muzzle?.layer||w.muzzle?.mounts?.some(m=>m.layer===n.name))&&n.texture===l.texture)):[];
   const entry={id:key,name:w.name,sourceUnit:id,mountType:handheld?'handheld':'fixed',compatibleUnits:[id],weapon:gun,presentation:{layers,animations:{},textures:{}}};
   for(const[n,f]of Object.entries(source.animations))entry.presentation.animations[n]=read(path.resolve(root+'/units/'+source.id,f));
   for(const l of layers){const dest='weapons/'+key+'/'+l.texture;copy(path.resolve(root+'/units/'+source.id,source.materials.textures[l.texture]),dest);entry.presentation.textures[l.texture]=dest;}
   if(handheld){c.handheldSlots[slot]=key;c.allowedWeapons.push(key);p.originalSlots[slot]=key;
    const baseKit=c.kits[0],kit='special_'+wid;if(!c.kits.some(k=>k.id===kit)){c.kits.push({id:kit,name:w.name,cost:baseKit.cost||0});c.kitSlots[kit]=+slot;c.kitMainSlots[kit]=[0,+slot];}
    if(w.category==='sniper'){gun.chargeSeconds=2;gun.fireMode='charge';gun.heat??={perShot:50,fullCharge:90,recovery:7.5,overheatRecovery:10};}
   }else{c.fixedSlots[slot]=key;gun.switchAnimation=false;gun.tuning.switchTime=.1;}
   entries[key]=entry;
   if(source===form&&!u.weapons[wid]){c.formOnlySlots??=[];if(!c.formOnlySlots.includes(+slot))c.formOnlySlots.push(+slot);}
  }
  const entry=entries[c.fixedSlots[slot]||c.handheldSlots[slot]],gun=entry.weapon;
  if(entry.mountType==='fixed'&&source===u)for(const kit of c.kits){if(!source.weaponKits.find(k=>k.id===kit.id)?.weapons.includes(wid))continue;const arr=c.kitSecondarySlots[kit.id]??=[];if(!arr.includes(+slot))arr.push(+slot);}
  if(/^Common_Grenade_/.test(wid))gun.icon='ui/weapon-icons/Grenade_2.png';
  if(w.category==='mortar'){
   gun.icon='ui/weapon-icons/Mortar_1.png';
   gun.mortar={range:3200,radius:150,delay:3,channel:3,count:Math.max(3,(w.attack?.steps||[]).reduce((n,s)=>n+(s.shots||0),0)),interval:.3};
   gun.energyMode='magazine';gun.infiniteAmmo=false;gun.tuning.magazine=gun.mortar.count*3;gun.tuning.reload=3;gun.tuning.interval=8;gun.reloadEnergy=(w.en||10)*3;gun.energyCost=0;delete gun.heat;delete gun.volley;delete gun.burst;
   gun.projectile.groundTarget=true;gun.tuning.range=3200;gun.tuning.speed=1000;gun.nativePayload={...gun.nativePayload,ProjectileExplosionRange:35,ProjectileBlastRange:60};
  }
  if(/ChestMS_Line/.test(wid)){gun.projectile.wireSeconds=1;gun.projectile.homingTurnRate=3.5;gun.lockSeconds=2;}
  for(const effect of [gun.hitEffect,...(gun.muzzleEffects||[])])if(fx[effect]){abilities.effects[effect]={...fx[effect],duration:fx[effect].duration??(fx[effect].endFrame-fx[effect].startFrame+1)/fx[effect].fps};copy(root+'/effects/'+fx[effect].texture,'effects/'+fx[effect].texture);for(const snd of fx[effect].sounds||[])copy(path.resolve(root+'/effects',snd.file),snd.file.replace('../',''));}
  if(gun.projectile?.texture)copy(path.resolve(root+'/units/'+source.id,gun.projectile.texture),gun.projectile.texture.replace('../../',''));
  if(gun.sound?.file)copy(path.resolve(root+'/units/'+source.id,gun.sound.file),gun.sound.file.replace('../../',''));
 }
 // Keep tackle as E; artillery now has its own selectable secondary slot.
 c.actions=c.actions.filter(k=>entries[k].weapon.type==='melee');if(!c.actions.length){const key=Object.keys(entries).find(k=>entries[k].weapon.id==='Common_Push_A'&&entries[k].compatibleUnits?.includes(id));if(key)c.actions=[key];}
 if(tf){tf.form.weaponOverrides={};tf.form.kitMap=tf.form.kitMap||u.skills.find(s=>s.type==='transform').source.kitMap;tf.form.defaultKit=u.skills.find(s=>s.type==='transform').source.kitId;tf.form.kitWeapons=Object.fromEntries(form.weaponKits.map(k=>[k.id,k.weapons]));
  for(const wid of Object.keys(form.weapons)){const w=resolve(form,wid);if(w.availability?.mergedInto||/_Fake$/.test(wid))continue;tf.form.weaponOverrides[wid]={muzzle:w.muzzle,clip:w.clip,attack:w.attack,displayIndex:w.displayIndex,disabled:false};}
 }
 save('data/armaments/units/'+file,c);save('data/armaments/profiles/'+file,p);
}
// Native handheld layers need a held-weapon condition: several guns share display index zero.
for(const e of Object.values(entries)){
 if(e.mountType==='handheld')for(const l of e.presentation.layers){l.visibleWhen??={};if(typeof l.visibleWhen.weaponDisplayIndex!=='object')l.visibleWhen.heldWeapon=e.weapon.id;}
 save('data/armaments/weapons/'+e.id+'.json',e);
}
for(const name of ['System_Red_Bot','System_Red_Top']){const e=abilities.effects[name];e.fps=15;e.duration=e.frames/e.fps;e.crossFade=true;e.rotation=0;e.offset={x:0,y:name.endsWith("Bot")?15:0};}
save('data/unit-abilities.json',abilities);
console.log('Native special weapons, artillery, wire missiles and transform bindings imported');
