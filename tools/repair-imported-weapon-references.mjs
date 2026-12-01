import fs from 'node:fs';import path from 'node:path';
import {alignReferenceWeapon,referenceWeaponKey} from '../public/import-weapon-reference.js';
import {resolveWeaponTemplates} from '../public/weapon-templates.js';
import {restoreNativeMissileCycle} from '../public/weapon-import-defaults.js';
const root='data/armaments',read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),write=(p,x)=>fs.writeFileSync(p,JSON.stringify(x,null,2)+'\n');
const load=sub=>Object.fromEntries(fs.readdirSync(root+'/'+sub).filter(f=>f.endsWith('.json')).map(f=>[f.slice(0,-5),read(root+'/'+sub+'/'+f)]));
const weapons=load('weapons'),units=load('units'),profiles=load('profiles'),templates=read(root+'/templates.json');
const compiled={weapons:structuredClone(weapons),templates:structuredClone(templates)};resolveWeaponTemplates(compiled);
const scope=new Set(['ce71-t1-import','0079-t1-tag-import'].flatMap(f=>read(root+'/'+f+'.json').added));
const aliases={},aligned=[],created=[];
const definitions=read('F:/ProjectGreed/assets/weapons.json').definitions;
const merge=(a,b)=>{const o=structuredClone(a||{});for(const[k,v]of Object.entries(b||{}))o[k]=v&&typeof v==='object'&&!Array.isArray(v)?merge(o[k],v):v;return o;};
function nativeWeapon(e){const u=read('public/assets/units/'+e.sourceUnit+'/source-unit.json'),r=u.weapons[e.weapon.id];if(!r)return null;const n=merge(definitions[r.ref],r.overrides);for(const k of r.remove||[])delete n[k];return n;}
// Two imported melee definitions escaped the native melee conversion.
for(const key of ['Common_Cqb_BBB_EMS_05M','EF_HarpoonGun_Cqb_B']){
 const e=weapons[key];if(!e||e.weapon.balanceReference)continue;const w=e.weapon,n=nativeWeapon(e);if(!n)throw Error('Missing native '+key);
 w.damageComponents=Object.fromEntries(Object.entries(n.damageComponents).map(([k,v])=>[k,v*2.5]));w.damagePerShot=Object.values(w.damageComponents).reduce((a,b)=>a+b,0);w.nativePayload=n.nativePayload;w.damageProfile={direct:{components:structuredClone(w.damageComponents),dp:n.nativePayload.DpDamage}};delete w.parameters;
 w.attack=n.attack;const stages=[];let stage,time=0;
 for(const step of n.attack.steps){time+=step.delay||0;if(step.animation){stage={clip:step.animation,start:time,strikes:0,effects:[]};stages.push(stage);}if(step.shots&&stage){const age=time-stage.start;if(!stage.strikes)stage.hitStart=age;stage.hitEnd=age+.2;stage.strikes+=step.shots;stage.effects.push(...step.swingEffects||[]);}}
 const active=stages.filter(x=>x.strikes);w.template='melee_native_'+key;w.meleeEffects=active.map(x=>x.effects);templates[w.template]={type:'melee',stages:active.map(({start,effects,...x})=>({...x,playbackRate:1,animationDuration:Math.max(x.hitEnd+.2,profiles[e.sourceUnit].animations[x.clip]?.duration||1)}))};w.balanceReference='native-melee-x2.5';aligned.push(key);
}

// Repair only newly imported placeholder definitions. Existing public balance is authoritative.
for(const [key,e]of Object.entries(weapons)){
 if(key.includes('@')||!scope.has(e.sourceUnit)||e.weapon.balanceReference||e.weapon.damagePerShot!==1500||e.weapon.type==='melee')continue;
 const ref=referenceWeaponKey(e.weapon);if(!ref||!compiled.weapons[ref])continue;
 alignReferenceWeapon(e,compiled.weapons[ref]);
 if(ref==='EF_GroundTypeMissileLauncher'){e.weapon.category='missile';restoreNativeMissileCycle(e);if(e.weapon.parameters){e.weapon.parameters.magazine=e.weapon.tuning.magazine;e.weapon.parameters.count=e.weapon.fireCycle?.length||1;}}
 if(ref==='ZN_Shotgun')e.weapon.category='shell_shotgun';
 aligned.push(key);
}
for(const [old,e]of Object.entries(weapons)){
 if(!old.includes('@'))continue;
 const base=old.split('@')[0],level=e.weapon.level||1;let key=base;
 if(level>1&&(weapons[base].weapon.level||1)!==level&&!/^Common_Push/.test(base)){
  key=base+'_Lv'+level;
  if(!weapons[key]){const n=structuredClone(weapons[base]);n.id=key;n.weapon.id=key;n.weapon.level=level;n.name=n.weapon.name=(n.name||base)+' Lv'+level;n.weapon.localization=undefined;
   const native=nativeWeapon(e);
   if(native&&n.weapon.type==='melee'){n.weapon.damageComponents=Object.fromEntries(Object.entries(native.damageComponents).map(([k,v])=>[k,v*2.5]));n.weapon.damagePerShot=Object.values(n.weapon.damageComponents).reduce((a,b)=>a+b,0);n.weapon.nativePayload=native.nativePayload;n.weapon.damageProfile={direct:{components:structuredClone(n.weapon.damageComponents),dp:native.nativePayload.DpDamage}};}
   weapons[key]=n;created.push(key);}
 }
 aliases[old]=key;
 const canonical=weapons[key];canonical.compatibleUnits=[...new Set([...(canonical.compatibleUnits||[]),...(e.compatibleUnits||[])])];
 // Store attachment geometry only. Never let a stale adapter override shared damage/ammo/effects.
 const p=profiles[e.sourceUnit];if(p){p.weaponAdapters??={};const previous=p.weaponAdapters[key]||{};delete p.weaponAdapters[old];
  const geometry={};for(const f of ['muzzle','displayIndex','readyDisplayIndex','requiredParts'])if(e.weapon[f]!==undefined)geometry[f]=structuredClone(e.weapon[f]);
  const presentation=structuredClone(e.presentation);
  for(const l of presentation?.layers||[])if(l.visibleWhen?.heldWeapon===e.weapon.id)l.visibleWhen.heldWeapon=canonical.weapon.id;
  // Handheld canonical art and animations are reusable; fixed emitters retain model bones.
  if(canonical.mountType==='handheld')delete geometry.muzzle;
  if(/^Common_Push/.test(base))delete geometry.displayIndex;
  p.weaponAdapters[key]={...previous,...(presentation?.layers?.length?{presentation}:{}),weapon:{...previous.weapon,...geometry}};
 }
}
const rewrite=v=>typeof v==='string'?(aliases[v]||v):Array.isArray(v)?v.map(rewrite):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[aliases[k]||k,rewrite(x)])):v;
const report={merged:aliases,aligned,created};console.log(JSON.stringify({merged:Object.keys(aliases).length,aligned:aligned.length,created}));
if(!process.argv.includes('--apply')){fs.mkdirSync('tmp/verification',{recursive:true});write('tmp/verification/import-weapon-repair-plan.json',report);process.exit();}
const backup='tmp/verification/weapon-repair-'+Date.now();fs.mkdirSync(backup,{recursive:true});fs.cpSync(root,backup+'/armaments',{recursive:true});
for(const [k,e]of Object.entries(weapons))if(!aliases[k])write(root+'/weapons/'+k+'.json',rewrite(e));
for(const [sub,all]of [['units',units],['profiles',profiles]])for(const[k,v]of Object.entries(all)){
 const out=rewrite(v);
 if(sub==='units'){
  for(const [slot,key]of Object.entries({...out.fixedSlots,...out.handheldSlots})){delete out.fixedSlots[slot];delete out.handheldSlots[slot];out[weapons[key].mountType==='handheld'?'handheldSlots':'fixedSlots'][slot]=key;}
  out.allowedWeapons=[...new Set([...out.allowedWeapons,...Object.values(out.handheldSlots)])].filter(key=>weapons[key]?.mountType==='handheld');
 }
 write(root+'/'+sub+'/'+k+'.json',out);
}
for(const sub of ['shields'])for(const[k,v]of Object.entries(load(sub)))write(root+'/'+sub+'/'+k+'.json',rewrite(v));
const prior=read(root+'/aliases.json');write(root+'/aliases.json',{...rewrite(prior),...aliases});
for(const k of Object.keys(aliases)){const target=path.resolve(root,'weapons',k+'.json');if(!target.startsWith(path.resolve(root,'weapons')+path.sep))throw Error('Unsafe target');fs.unlinkSync(target);}
write(root+'/templates.json',templates);write('tmp/verification/import-weapon-repair.json',report);console.log('Backup '+backup);
