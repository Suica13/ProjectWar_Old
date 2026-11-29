import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
import {readArmory,compileArmaments,stripTurnBasedStats} from './build-armaments.mjs';
const mod=process.env.PROJECTWAR_MOD_ROOT||'E:/RustedWarfare_Reunion/mods/units/GW_BattleUniverse_DLC_0079';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const baseline=readArmory(),seed=read('public/assets/rgm79.json'),before=compileArmaments(seed,structuredClone(baseline));
const cache=new Map();
function ini(file){
 if(cache.has(file))return cache.get(file);
 let raw=fs.readFileSync(file,'utf8').replace(/\r/g,'');
 raw=raw.replace(/"""([\s\S]*?)"""/g,(_,s)=>s.replace(/\n/g,' '));
 const own={};let section='core';
 for(const line of raw.split('\n')){const m=line.trim().match(/^\[([^\]]+)\]$/);if(m){section=m[1];continue;}const p=line.match(/^\s*([^:#][^:]*?)\s*:\s*(.*)$/);if(p)(own[section]??={})[p[1].trim()]=p[2].trim();}
 const result={};cache.set(file,result);
 for(const ref of (own.core?.copyFrom||'').split(',').map(s=>s.trim()).filter(Boolean)){
  const relative=ref.replace(/^ROOT:/,'').replace(/\\/g,'/').replace(/^\//,'');
  const target=ref.startsWith('ROOT:')?path.join(mod,relative):path.resolve(path.dirname(file),relative);
  if(!fs.existsSync(target))throw Error('Missing inherited source '+target);
  for(const[k,v]of Object.entries(ini(target)))result[k]={...result[k],...v};
 }
 for(const[k,v]of Object.entries(own))result[k]={...result[k],...v};
 return result;
}
function section(data,key,seen=new Set()){
 if(seen.has(key))throw Error('Section inheritance cycle '+key);seen.add(key);const own=data[key]||{};let inherited={};
 for(const parent of (own['@copyFromSection']||'').split(',').map(s=>s.trim()).filter(Boolean))inherited={...inherited,...section(data,parent,new Set(seen))};
 return {...inherited,...own};
}
const report={checked:0,changedSounds:0,smallBeams:[],fallbacks:[],unresolved:[],weapons:{}};
const edits=[];
for(const [key,entry]of Object.entries(baseline.weapons)){
 const e=read('data/armaments/weapons/'+key+'.json'),w=e.weapon;if(w.disabled||w.type==='melee')continue;
 let source=w.levelSource||w.nativeTiming?.source||w.source?.file;
 if(!source){report.unresolved.push([key,'no source']);continue;}
 let file=path.join(mod,source);
 if(!fs.existsSync(file)&&source.includes('_Lv2')){source=source.replace('_Lv2','');file=path.join(mod,source);report.fallbacks.push({key,source,reason:'Lv2 shares Lv1 presentation'});}
 if(!fs.existsSync(file)){report.unresolved.push([key,source]);continue;}
 const data=ini(file),barrels=[w.nativeTiming?.barrel,...(w.source?.barrels||[]).map(b=>b.id),w.sourceName,w.id].filter(Boolean);
 const keys=[...new Set([...barrels.map(b=>'turret_'+b),...Object.keys(data).filter(k=>k.startsWith('turret_'))])];
 const candidates=keys.filter(k=>data[k]).map(k=>({key:k,...section(data,k)})).filter(t=>t.shoot_sound!==undefined);
 const chosen=candidates.find(t=>t.shoot_sound!=='none'&&t.shoot_sound!=='')||candidates[0];
 if(!chosen){report.unresolved.push([key,'no firing sound declaration']);continue;}
 report.checked++;
 const old=JSON.stringify(w.sound);
 if(chosen.shoot_sound==='none'||!chosen.shoot_sound)delete w.sound;
 else{
  const ref=chosen.shoot_sound.replace(/^ROOT:/,'').replace(/\\/g,'/').replace(/^\//,'');
  const original=path.join(mod,ref);if(!fs.existsSync(original))throw Error('Missing sound '+original);
  const dest='sounds/'+path.basename(ref);fs.copyFileSync(original,'public/assets/'+dest);
  w.sound={file:'../../'+dest,volume:Number(chosen.shoot_sound_vol??.5)};
 }
 if(old!==JSON.stringify(w.sound))report.changedSounds++;
 for(const k of Object.keys(w.editorOverrides||{}))if(k==='sound'||k.startsWith('sound.'))delete w.editorOverrides[k];
 if(w.category==='beam_gun'&&w.projectile){w.projectile.texture='../../projectiles/Beam_1.png';if(w.editorOverrides?.['projectile.texture'])w.editorOverrides['projectile.texture']=w.projectile.texture;report.smallBeams.push(key);}
 report.weapons[key]={source,turret:chosen.key,sound:w.sound||null,smallBeam:w.category==='beam_gun'};
 edits.push([key,e]);
}
if(report.unresolved.length){console.log(JSON.stringify(report.unresolved));throw Error('Unresolved native presentation; no weapon definitions written');}
const small='E:/RustedWarfare_Reunion/mods/units/GW_BattleUniverse_Main/Resource/Image/Bullet/Beam/Beam_1.png';fs.copyFileSync(small,'public/assets/projectiles/Beam_1.png');
// Prove the complete compiled runtime differs ONLY in the requested presentation fields.
const afterArmory=structuredClone(baseline);for(const[key,e]of edits)afterArmory.weapons[key]=e;
afterArmory.weapons=stripTurnBasedStats(afterArmory.weapons);
const after=compileArmaments(seed,afterArmory);
function withoutPresentation(value){if(Array.isArray(value))return value.map(withoutPresentation);if(!value||typeof value!=='object')return value;const o={};for(const[k,v]of Object.entries(value)){if(k==='sound'||k==='sound.file'||k==='sound.volume'||k==='projectile.texture')continue;if(k==='projectile'){o[k]=withoutPresentation(v);delete o[k].texture;}else o[k]=withoutPresentation(v);}return o;}
assert.equal(JSON.stringify(withoutPresentation(after)),JSON.stringify(withoutPresentation(before)),'Combat data must remain unchanged');
fs.writeFileSync('tmp/native-fire-before.json',JSON.stringify(before));
for(const[key,e]of edits)fs.writeFileSync('data/armaments/weapons/'+key+'.json',JSON.stringify(e,null,2)+'\n');
fs.writeFileSync('data/native-fire-presentation.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({...report,weapons:Object.keys(report.weapons).length}));
