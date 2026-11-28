import fs from 'node:fs';
import path from 'node:path';
const dir='data/armaments',mod='E:/RustedWarfare_Reunion/mods/units/GW_BattleUniverse_DLC_0079';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n'),clone=structuredClone;
const files=fs.readdirSync(dir+'/weapons'),entries=Object.fromEntries(files.map(f=>[f.slice(0,-5),read(dir+'/weapons/'+f)]));
if(Object.values(entries).some(e=>e.sharedMelee)){console.log('Shared melee library already migrated');process.exit(0);}
const old=Object.values(entries).filter(e=>e.mountType==='handheld'&&e.weapon.type==='melee');
const templates=read(dir+'/templates.json'),allAnimations=Object.assign({},...old.map(e=>e.presentation.animations));
const effects=read('data/visual-effects.json');effects.effects??={};
const runtime=read('public/assets/rgm79.json');
const mapping={},generated={};
function normalize(e){
 e=clone(e);e.id=e.id.split('@')[0];e.sharedMelee=true;delete e.compatibleUnits;
 const w=e.weapon;w.level=1;delete w.editorOverrides;
 const source=(w.levelSource||w.nativeTiming?.source||'').replace(/_Lv\d+/g,'');
 if(source&&fs.existsSync(mod+'/'+source)){
  const raw=fs.readFileSync(mod+'/'+source,'utf8'),components={};
  for(const [native,type]of [['CqbDamage','melee'],['CqbBeamDamage','meleeBeam'],['CqbShellDamage','meleeShell']]){
   const match=raw.match(new RegExp('(?:^|[\\s|])'+native+':\\s*([0-9.]+)','m'));
   if(match){components[type]=Number(match[1]);w.nativePayload[native]=Number(match[1]);}
  }
  if(Object.keys(components).length){w.damageComponents=components;w.damagePerShot=Object.values(components).reduce((a,b)=>a+b,0);}
  w.levelSource=source;e.nativeBalanceSource={file:source,damageComponents:clone(w.damageComponents)};
 }
 // Portable weapons must never carry a donor MS arm or an unrelated gun.
 const texture=e.presentation.layers.find(l=>l.name===w.id)?.texture||e.presentation.layers.find(l=>!l.name.startsWith('Body_')&&!l.name.startsWith('Arm'))?.texture;
 e.presentation.layers=e.presentation.layers.filter(l=>l.texture===texture&&!l.name.startsWith('Body_'));
 for(const l of e.presentation.layers){delete l.visibleWhen?.kit;if(l.visibleWhen?.heldWeapon)l.visibleWhen.heldWeapon=w.id;}
 e.presentation.textures=Object.fromEntries(Object.entries(e.presentation.textures).filter(([k])=>e.presentation.layers.some(l=>l.texture===k)));
 return e;
}
for(const oldEntry of old){const id=oldEntry.id.split('@')[0];mapping[oldEntry.id]=id;if(!generated[id]||oldEntry.id===id)generated[id]=normalize(oldEntry);}
const stages={A:templates.melee_A.stages[0],F:templates.melee_F.stages[0],B:templates.melee_B.stages[0]};
function variant(base,id,combo){
 const e=clone(base),w=e.weapon;e.id=id;w.id=id;
 const template='melee_'+combo.split('').join('_');templates[template]??={type:'melee',stages:[...combo].map(c=>clone(stages[c]))};w.template=template;
 w.clip=templates[template].stages[0].clip;
 const color=/Yellow/.test(base.id)?'Yellow':/Beam/.test(base.id)?'Pink':'White';
 const flipped=e.presentation.layers.some(l=>l.visibleWhen?.weaponDisplayIndex===11);
 w.attack={startAnimation:w.clip,steps:[]};w.meleeEffects=[];
 for(const c of combo){const clip=stages[c].clip,index=flipped&&c==='A'?11:w.displayIndex??1;
  const fx=`Cqb_Fire_${c==='B'?2:1}_${color}_${c==='F'?'L':'R'}`;
  w.attack.steps.push({animation:clip,delay:0},{weaponDisplayIndex:index,delay:0},{shots:1,delay:stages[c].sourceWindup,swingEffects:[fx]});w.meleeEffects.push([fx]);
  e.presentation.animations[clip]=clone(allAnimations[clip]);
 }
 for(const l of e.presentation.layers)if(l.visibleWhen?.heldWeapon)l.visibleWhen.heldWeapon=id;
 generated[id]=e;return e;
}
for(const [base,family,combos]of [
 ['EF_BeamSaber_A','EF_BeamSaber',['A','F','AF','BF','AFB']],
 ['EF_BeamJavelin_BF_B','EF_BeamJavelin',['AF','BF','AFB']],
 ['ZN_HeatHawk_A','ZN_HeatHawk',['A','F','AF','BF','AFB']],
 ['ZN_HeatSaber_A','ZN_HeatSaber',['A','F','AF','BF','AFB']],
 ['ZN_HeatSword_AF_A','ZN_HeatSword',['A','F','AF','BF','AFB']],
 ['ZN_TwinBeamSword_A','ZN_TwinBeamSword',['A','F','AF','BF','AFB']]]){
 for(const combo of combos){const id=family+'_'+combo;if(!generated[id])variant(generated[base],id,combo);}
}
// Retain the original multi-hand sequences rather than relabeling them as a single-hand combo.
const families=[['EF_BeamSaber','\u5149\u675f\u519b\u5200'],['EF_BeamJavelin','\u5149\u675f\u6807\u67aa'],['EF_BeamDagger','\u5149\u675f\u77ed\u5251'],['ZN_HeatHawk','\u70ed\u80fd\u65a7'],['ZN_HeatSword','\u70ed\u80fd\u5251'],['ZN_HeatSaber','\u70ed\u80fd\u519b\u5200'],['ZN_TwinBeamSword','\u53cc\u5203\u5149\u675f\u519b\u5200']];
for(const e of Object.values(generated)){
 const f=families.find(([prefix])=>e.id.startsWith(prefix));const combo=(e.weapon.template||'melee_B').replace(/^melee_/,'').replaceAll('_','');
 const specific=e.id.includes('ACT')?'_ACT':e.id.includes('MS_07B3')?'_B3':e.id.includes('MS_07H8')?'_H8':'';
 e.name=e.weapon.name=(f?.[1]||e.weapon.name)+(e.id.includes('Double')?'_\u53cc\u6301':'')+specific+'_'+combo+' Lv1';
 e.weapon.localization={zh:{name:e.name}};e.meleeVariant={combo,level:1,color:e.id.includes('Beam')?(e.id.includes('Yellow')?'Yellow':e.id.startsWith('ZN_Twin')?'Yellow':'Pink'):null};
}
// Consolidate equivalent AF/BF aliases before changing any references.
for(const [from,to]of [['EF_BeamSaber_AF_A','EF_BeamSaber_AF'],['EF_BeamJavelin_BF_B','EF_BeamJavelin_BF'],['ZN_HeatSaber_AF_A','ZN_HeatSaber_AF'],['ZN_HeatSword_AF_A','ZN_HeatSword_AF']]){
 generated[to]=generated[from];generated[to].id=to; // Native weapon id remains stable for animation visibility.
 delete generated[from];for(const key of Object.keys(mapping))if(mapping[key]===from)mapping[key]=to;
}
const rotations={Pink:0,Yellow:100,Green:190,Blue:290};
for(const original of Object.values(generated).filter(e=>e.meleeVariant.color))for(const color of Object.keys(rotations)){
 if(color===original.meleeVariant.color)continue;
 const id=original.id+'_'+color;if(generated[id])continue;
 const e=clone(original),oldId=e.weapon.id;e.id=id;e.weapon.id=id;e.meleeVariant.color=color;
 e.name=e.weapon.name=original.name.replace(' Lv1','_'+color+' Lv1');e.weapon.localization={zh:{name:e.name}};
 const hue=rotations[color]-rotations[original.meleeVariant.color];
 for(const l of e.presentation.layers){l.hueRotate=hue;if(l.visibleWhen?.heldWeapon)l.visibleWhen.heldWeapon=id;}
 const swap=v=>{if(typeof v==='string'&&/^Cqb_Fire_/.test(v)&&/Pink|Yellow|Green|Blue/.test(v)){
   const target=v.replace(/Pink|Yellow|Green|Blue/,color);
   if(!runtime.effects[target]&&!effects.effects[target]){const src=runtime.effects[v]||effects.effects[v];if(!src)throw Error('Missing effect '+v);effects.effects[target]={...clone(src),hueRotate:hue};}
   return target;
  }if(Array.isArray(v))return v.map(swap);if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,swap(x)]));return v;};
 e.weapon=swap(e.weapon);generated[id]=e;
}
for(const file of fs.readdirSync(dir+'/units')){
 const p=dir+'/units/'+file,c=read(p),profilePath=dir+'/profiles/'+file,profile=read(profilePath);
 // Remove donor-specific melee attachments; the compiler adds the shared weapon once.
 const oldKeys=[...Object.values(profile.originalSlots),...Object.values(profile.originalKitMelee)];
 const remove=new Set(oldKeys.flatMap(k=>entries[k]?.weapon.type==='melee'&&entries[k]?.mountType==='handheld'?entries[k].presentation.layers.filter(l=>!/^Arm/.test(l.name)).map(l=>l.name):[]));
 profile.layers=profile.layers.filter(l=>!remove.has(l.name));
 const replace=v=>typeof v==='string'?(mapping[v]||v):Array.isArray(v)?v.map(replace):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,replace(x)])):v;
 save(p,replace(c));save(profilePath,replace(profile));
}
for(const e of Object.values(generated))save(dir+'/weapons/'+e.id+'.json',e);
for(const e of old)if(!generated[e.id])fs.unlinkSync(path.resolve(dir,'weapons',e.id+'.json'));
save(dir+'/templates.json',templates);save('data/visual-effects.json',effects);
console.log({sharedMelee:Object.keys(generated).length,migrated:Object.keys(mapping).length});
