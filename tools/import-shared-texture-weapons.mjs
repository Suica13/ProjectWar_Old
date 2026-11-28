import fs from 'node:fs';import path from 'node:path';
const root='data/armaments',greed='F:/ProjectGreed/assets',mod='E:/RustedWarfare_Reunion/mods/units/GW_BattleUniverse_DLC_0079';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n'),clone=structuredClone;
const definitions=read(greed+'/weapons.json').definitions,fx=read(greed+'/effects/effects.json'),visual=read('data/visual-effects.json'),templates=read(root+'/templates.json');
const entries=Object.fromEntries(fs.readdirSync(root+'/weapons').map(f=>[f.slice(0,-5),read(root+'/weapons/'+f)])),initial=Object.values(entries);
const animationBank=Object.assign({},...initial.map(e=>e.presentation.animations));
const portable=initial.filter(e=>e.mountType==='handheld'),textures=new Set(portable.flatMap(e=>Object.keys(e.presentation.textures)));
const sources=new Map();
for(const id of fs.readdirSync(greed+'/units')){const file=greed+'/units/'+id+'/unit.json';if(!fs.existsSync(file))continue;const u=read(file);for(const [wid,ref]of Object.entries(u.weapons||{}))if(!sources.has(wid))sources.set(wid,{u,id,ref});}
const sourceOf=w=>w.levelSource||w.nativeTiming?.source;
const imageNames=w=>{const file=mod+'/'+sourceOf(w);if(!fs.existsSync(file))return [];return [...fs.readFileSync(file,'utf8').matchAll(/^image:\s*.*[\\/]([^\\/\r\n]+\.png)/gm)].map(m=>m[1]);};
const copy=(from,to)=>{fs.mkdirSync(path.dirname('public/assets/'+to),{recursive:true});fs.copyFileSync(from,'public/assets/'+to);};
function numbers(e,native,level){const w=e.weapon,p=native.nativePayload||{};w.level=level;w.nativePayload={...w.nativePayload,...Object.fromEntries(Object.entries(p).filter(([,v])=>typeof v==='number'))};
 const mapping={BeamDamage:'beam',ShellDamage:'shell',CqbDamage:'melee',CqbBeamDamage:'meleeBeam',CqbShellDamage:'meleeShell'};w.damageComponents=Object.fromEntries(Object.entries(mapping).filter(([k])=>p[k]>0).map(([k,v])=>[v,p[k]]));if(!Object.keys(w.damageComponents).length)w.damageComponents=clone(native.damageComponents||w.damageComponents);
 w.damagePerShot=Object.values(w.damageComponents).reduce((a,b)=>a+b,0);w.levelSource=sourceOf(native);e.nativeBalanceSource={file:w.levelSource,damageComponents:clone(w.damageComponents)};
 for(const k of ['en','energyCost','reloadEnergy'])if(k==='en'&&native.en!=null)w.en=native.en;
 // Upgrade only scalar balance values, never the animation, muzzle, projectile art or attack sequence.
 if(level>1){const baseline=e.libraryVariant?.nativeLevelOne;const low=baseline&&definitions[baseline];if(low?.en>0){if(w.energyCost)w.energyCost*=native.en/low.en;if(w.reloadEnergy)w.reloadEnergy*=native.en/low.en;}if(native.projectile?.speed&&low?.projectile?.speed)w.tuning.speed*=native.projectile.speed/low.projectile.speed;}
 for(const c of w.combos||[]){c.dpDamage=w.nativePayload.DpDamage||0;c.cqbDamage=w.damageComponents.melee||0;c.beamDamage=w.damageComponents.beam||0;c.shellDamage=w.damageComponents.shell||0;}
}
function describe(w){const clips=[...new Set([w.clip,...(w.attack?.steps||[]).map(s=>s.animation)].filter(Boolean))];if(/Double/.test(clips.join(' ')+' '+w.id))return '\u53cc\u6301\u52a8\u753b';if(/_L(?:_|$)/.test(clips.join(' ')))return '\u5de6\u624b\u52a8\u753b';return clips.map(k=>k.replace(/^Common_(Shoot|Melee)_/,'')).join(' / ')+'\u52a8\u753b';}
// Greed may only reference Lv2 although the MOD also has the same weapon's Lv1 file.
for(const [key,n]of Object.entries(definitions))if(n.level===2&&!Object.values(definitions).some(x=>x.level===1&&x.sourceName===n.sourceName)){
 const source=sourceOf(n)?.replace(/_Lv2(?=\.gw)/,''),file=mod+'/'+source;if(!source||!fs.existsSync(file))continue;
 const w=clone(n);w.level=1;w.levelSource=source;const raw=fs.readFileSync(file,'utf8');
 for(const stat of ['BeamDamage','ShellDamage','CqbDamage','CqbBeamDamage','CqbShellDamage','DpDamage','ProjectileSpeed']){const m=raw.match(new RegExp('(?:^|[\\s|])'+stat+':\\s*([0-9.]+)','m'));if(m)w.nativePayload[stat]=+m[1];}
 definitions[key.replace(/__lv2$/,'__lv1')]=w;
}
const added=[];
for(const [defKey,n]of Object.entries(definitions)){
 if(n.level!==1||n.availability?.mergedInto||/_Fake$|_Fixed_|_Double_L$/.test(n.sourceName)||!sourceOf(n))continue;
 if(initial.some(e=>e.weapon.id===n.sourceName||e.weapon.level===1&&sourceOf(e.weapon)===sourceOf(n)))continue;
 const shared=imageNames(n).filter(t=>textures.has(t));if(!shared.length)continue;
 const donor=portable.find(e=>e.weapon.type===n.type&&e.weapon.category===n.category&&Object.keys(e.presentation.textures).some(t=>shared.includes(t)));if(!donor)continue;
 const e=clone(donor),id=n.sourceName,w={...clone(donor.weapon),...clone(n),id,tuning:clone(donor.weapon.tuning)};e.id=id;e.weapon=w;e.sharedTextureVariant=true;delete e.compatibleUnits;delete w.combos;delete w.editorOverrides;delete w.availability;
 e.libraryVariant={base:donor.id,nativeLevelOne:defKey,animation:describe(w)};e.name=n.name+'_'+ '['+e.libraryVariant.animation+'] Lv1';w.name=n.name;w.localization=clone(n.localization||{zh:{name:n.name}});w.level=1;
 if(n.projectile)w.projectile={...clone(donor.weapon.projectile),...clone(n.projectile)};
 const found=sources.get(id),source=found?.u;e.presentation={layers:[],textures:{},animations:{}};
 let layers=source?.layers.filter(l=>shared.includes(l.texture)&&(l.name.startsWith(id)||l.visibleWhen?.heldWeapon===id));if(!layers?.length)layers=donor.presentation.layers.filter(l=>shared.includes(l.texture));
 for(const old of layers){const l=clone(old);l.visibleWhen={...l.visibleWhen,heldWeapon:id};delete l.visibleWhen.kit;e.presentation.layers.push(l);if(source?.materials.textures[l.texture]){const dest='weapons/'+id+'/'+l.texture;copy(path.resolve(greed+'/units/'+found.id,source.materials.textures[l.texture]),dest);e.presentation.textures[l.texture]=dest;}else e.presentation.textures[l.texture]=donor.presentation.textures[l.texture];}
 if(!e.presentation.layers.some(l=>l.visibleWhen?.weaponDisplayIndex===w.displayIndex)){const previous=donor.weapon.displayIndex??0;for(const l of e.presentation.layers)if(l.visibleWhen?.weaponDisplayIndex===previous)l.visibleWhen.weaponDisplayIndex=w.displayIndex??previous;}
 const clips=new Set([w.clip,...(w.attack?.steps||[]).map(s=>s.animation)].filter(Boolean));for(const clip of clips){const local=source?.animations[clip];const anim=local?read(path.resolve(greed+'/units/'+found.id,local)):animationBank[clip];if(!anim)throw Error('Missing animation '+id+'/'+clip);e.presentation.animations[clip]=anim;}
 if(w.type==='melee'){
  e.sharedMelee=true;delete e.meleeVariant;const stages=[];let stage,time=0;for(const step of w.attack.steps){time+=step.delay||0;if(step.animation){stage={clip:step.animation,start:time,strikes:0,swingEffects:[]};stages.push(stage);}if(step.shots){stage.sourceWindup??=time-stage.start;stage.strikes+=step.shots;stage.swingEffects.push(...step.swingEffects||[]);}}
  const hits=stages.filter(s=>s.strikes),key='melee_'+hits.map(s=>s.clip.replace('Common_Melee_','')).join('_');templates[key]??={type:'melee',stages:hits.map(s=>({clip:s.clip,sourceWindup:s.sourceWindup,hitStart:.2,hitEnd:.4,playbackRate:1.25,animationDuration:Math.max(.45,.2+(e.presentation.animations[s.clip].duration-s.sourceWindup)/1.25),strikes:s.strikes}))};w.template=key;w.meleeEffects=hits.map(s=>s.swingEffects);
 }else{delete e.sharedMelee;delete e.meleeVariant;}
 numbers(e,n,1);
 for(const effect of [...(w.meleeEffects||[]).flat(),...(w.muzzleEffects||[]),w.hitEffect])if(fx[effect]){const f=clone(fx[effect]);f.duration??=(f.endFrame-f.startFrame+1)/f.fps;visual.effects[effect]=f;copy(greed+'/effects/'+f.texture,'effects/'+f.texture);}
 for(const file of [w.projectile?.texture,w.sound?.file])if(file?.startsWith('../../'))copy(path.resolve(greed+'/units/'+(found?.id||donor.sourceUnit),file),file.replace('../../',''));
 entries[id]=e;save(root+'/weapons/'+id+'.json',e);added.push(id);
}
// Resolve portable mounts from the imported variant, not the donor weapon's layer names.
for(const id of added){const e=entries[id],w=e.weapon;if(w.type==='melee')continue;
 e.presentation.layers=e.presentation.layers.filter(l=>!l.name.endsWith('_NotUsing'));
 const held=e.presentation.layers.filter(l=>/^(Right|Left)(Arm|Weapon)$/.test(l.bone));if(!held.length)throw Error('No handheld mount '+id);
 if(!e.presentation.layers.some(l=>l.name===w.muzzle?.layer))w.muzzle={layer:held[0].name,point:w.muzzle?.point||{x:0,y:-12}};
 if(/Double/.test(w.id)&&held.some(l=>l.bone.startsWith('Right'))&&held.some(l=>l.bone.startsWith('Left'))){
  const pair=['Right','Left'].map(side=>held.find(l=>l.bone.startsWith(side)));w.muzzle={mounts:pair.map(l=>({layer:l.name,point:w.muzzle.point||{x:0,y:-12}}))};
  let time=0;w.fireCycle=[];for(const step of w.attack.steps){time+=step.delay||0;for(let i=0;i<(step.shots||0);i++)w.fireCycle.push({time,barrel:step.muzzleIndex||0});}const origin=w.fireCycle[0].time;for(const step of w.fireCycle)step.time-=origin;
  w.volley={count:w.fireCycle.length,interval:w.fireCycle[1]?.time||0,schedule:w.fireCycle};w.shotClips=w.attack.steps.filter(step=>step.animation).map(step=>step.animation);
 }
 save(root+'/weapons/'+id+'.json',e);
}
const upgrades=[];
for(const base of Object.values(entries).filter(e=>e.mountType==='handheld'&&e.weapon.level===1&&!e.id.includes('@')&&!e.libraryVariant?.upgradeOf)){
 const matches=Object.entries(definitions).filter(([,n])=>n.level===2&&(n.sourceName===base.weapon.id||sourceOf(n)?.replace(/_Lv2(?=\.gw)/,'')===sourceOf(base.weapon)));
 if(!matches.length)continue;const [key,n]=matches[0],id=base.id+'_Lv2';if(entries[id])continue;
 const e=clone(base);e.id=id;e.weapon.id=id;e.weapon.level=2;e.libraryVariant={...e.libraryVariant,upgradeOf:base.id,animation:describe(base.weapon),nativeLevelOne:Object.keys(definitions).find(k=>definitions[k].level===1&&definitions[k].sourceName===n.sourceName)};
 e.name=(base.weapon.name||base.name).replace(/ Lv1$/,'')+'_['+e.libraryVariant.animation+'] Lv2';e.weapon.name=(base.weapon.name||base.name).replace(/ Lv1$/,'')+' Lv2';e.weapon.localization={zh:{name:e.weapon.name}};
 for(const l of e.presentation.layers)if(l.visibleWhen?.heldWeapon)l.visibleWhen.heldWeapon=id;
 numbers(e,n,2);save(root+'/weapons/'+id+'.json',e);entries[id]=e;upgrades.push(id);
}
save(root+'/templates.json',templates);save('data/visual-effects.json',visual);console.log({added,upgrades});
