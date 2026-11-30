import fs from 'node:fs';import path from 'node:path';
const root='data/armaments',src='F:/ProjectGreed/assets',read=p=>JSON.parse(fs.readFileSync(p)),save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n'),clone=structuredClone;
const defs=read(src+'/weapons.json').definitions,templates=read(root+'/templates.json'),visual=read('data/visual-effects.json'),fx=read(src+'/effects/effects.json'),ids=read(root+'/ce71-t1-import.json').units;
const entries=Object.fromEntries(fs.readdirSync(root+'/weapons').map(f=>{const e=read(root+'/weapons/'+f);return[e.id,e]})),remap={},report={repaired:[],merged:{},pixy:[]};
const merge=(a,b)=>{let o=clone(a||{});for(const[k,v]of Object.entries(b||{}))o[k]=v&&typeof v==='object'&&!Array.isArray(v)?merge(o[k],v):v;return o;};
const copy=(a,b)=>{fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(a,b);};
function repair(key,native,u){
 let e=entries[key]||clone(entries.EF_BeamSaber_A),old=entries[key]?.weapon;e=clone(e);const w={...clone(entries.EF_BeamSaber_A.weapon),...clone(native),id:key,slot:'primary',energyMode:'none',infiniteAmmo:true,energyCost:0,reloadEnergy:0,en:0,costIncrement:old?.costIncrement||0};
 for(const k of ['combos','editorOverrides','damageProfile','parameters','projectile','meleeVariant'])delete w[k];
 w.damageComponents=Object.fromEntries(Object.entries(native.damageComponents||{}).map(([k,v])=>[k,v*2.5]));w.damagePerShot=Object.values(w.damageComponents).reduce((a,b)=>a+b,0);w.tuning={...old?.tuning,magazine:0,reload:0,speed:0,range:140,interval:native.nativeTiming?.cooldown||1,windup:0,switchTime:.2};
 const stages=[];let stage,time=0,index=native.displayIndex??1;
 for(const s of native.attack?.steps||[]){time+=s.delay||0;if(s.animation){stage={clip:s.animation,start:time,sourceWindup:0,hitStart:0,hitEnd:0,playbackRate:1,animationDuration:1,strikes:0,effects:[]};stages.push(stage);}if(s.weaponDisplayIndex!=null)index=s.weaponDisplayIndex;if(s.shots&&stage){const age=time-stage.start;if(!stage.strikes){stage.sourceWindup=age;stage.hitStart=age;stage.displayIndex=index;}stage.hitEnd=age+.2;stage.strikes+=s.shots;stage.effects.push(...s.swingEffects||[]);}}
 const anims={};for(const s of stages){const file=u.animations[s.clip];if(file){anims[s.clip]=read(path.resolve(src,'units',u.id,file));s.animationDuration=Math.max(anims[s.clip].duration,s.hitEnd+.15);}else throw Error('Missing animation '+u.id+' '+s.clip);}
 const active=stages.filter(s=>s.strikes);if(!active.length)return;
 w.meleeEffects=active.map(s=>[...new Set(s.effects)]);w.template='melee_native_'+key;templates[w.template]={type:'melee',stages:active.map(({effects,start,...s})=>s)};w.clip=active[0].clip;w.swingAnchor='weapon';
 const stem=key.replace(/_Lv\d+$/,'').replace(/_BF_B$/,'_BF'),layers=u.layers.filter(l=>l.name.startsWith(stem)&&!/^Body/.test(l.name));const textures={};
 for(const l of layers){delete l.visibleWhen?.kit;l.visibleWhen={...l.visibleWhen,heldWeapon:key};const f=u.materials.textures[l.texture],dest='weapons/native-ce/'+path.basename(f);copy(path.resolve(src,'units',u.id,f),'public/assets/'+dest);textures[l.texture]=dest;}
 const names={OMNI_GAT_X105_AntiShipSword_BF_B:'强袭对舰刀_BF',OMNI_GAT_X105_Dagger_Double_DBDF:'强袭双短刀_DBDF',OMNI_GAT_X105_S_RocketAnchor:'剑装强袭火箭锚',OMNI_GAT_X207_RocketAnchor:'迅雷火箭锚',OMNI_GAT_X105_S_ThrowBoomerang:'剑装强袭光束回旋镖',ZAFT_ZGMF_1017_SB_A:'吉恩重斩刀_A',ZAFT_ZGMF_1017_SB_BF_B:'吉恩重斩刀_BF'};
 const name=names[key]||old?.name||key;Object.assign(e,{id:key,name,sourceUnit:u.id,mountType:layers.length?'handheld':'fixed',weapon:w,presentation:{layers,textures,animations:anims},nativeMeleeSource:{mod:'BattleUniverseSEED',source:native.levelSource||native.source?.file,adaptation:'Native stages, timing and effects; damage x2.5'}});w.name=name;w.localization={zh:{name}};delete e.compatibleUnits;delete e.meleeVariant;
 if(!layers.length)e.compatibleUnits=ids.filter(id=>read(src+'/units/'+id+'/unit.json').weapons[key]);
 entries[key]=e;save(root+'/weapons/'+key+'.json',e);report.repaired.push(key);
 for(const k of w.meleeEffects.flat()){if(!fx[k])continue;visual.effects[k]??={...fx[k],duration:fx[k].duration??(fx[k].endFrame-fx[k].startFrame+1)/fx[k].fps};copy(src+'/effects/'+fx[k].texture,'public/assets/effects/'+fx[k].texture);}
}
const repaired=new Set;
for(const id of ids){const u=read(src+'/units/'+id+'/unit.json'),c=read(root+'/units/'+id+'.json');
 for(const [nativeKey,ref]of Object.entries(u.weapons)){const w=merge(defs[ref.ref],ref.overrides);for(const k of ref.remove||[])delete w[k];if(w.type!=='melee')continue;
 let key=nativeKey==='Common_Push_A'?'Common_Push_A':nativeKey.replace(/^Common_Cqb_/,'CloseCombat_');const level=w.level||1;if(level>1&&entries[key+'_Lv'+level])key+='_Lv'+level;
 const special=/^(OMNI|ZAFT)/.test(nativeKey);if((special||!entries[key]||key==='EF_BeamSaber_BF_B')&&!repaired.has(key)){repair(key,w,u);repaired.add(key);}
 if(!entries[key])continue;
 for(const [old,e]of Object.entries(entries))if(e.sourceUnit===id&&e.weapon.id===nativeKey&&old!==key)remap[old]=key;
 c.mainWeaponSlots??={};c.mainWeaponSlots[0]??=[];if(!c.mainWeaponSlots[0].includes(key))c.mainWeaponSlots[0].push(key);
 if(entries[key].mountType==='handheld'){c.allowedWeapons??=[];if(!c.allowedWeapons.includes(key))c.allowedWeapons.push(key);}
 }
 save(root+'/units/'+id+'.json',c);
}
function rewrite(v){if(typeof v==='string')return remap[v]||v;if(Array.isArray(v))return v.map(rewrite);if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[remap[k]||k,rewrite(x)]));return v;}
for(const folder of ['units','profiles','shields'])for(const f of fs.readdirSync(root+'/'+folder)){const p=root+'/'+folder+'/'+f,v=read(p),n=rewrite(v);if(JSON.stringify(v)!==JSON.stringify(n))save(p,n);}
for(const[k,v]of Object.entries(remap)){fs.unlinkSync(root+'/weapons/'+k+'.json');report.merged[k]=v;}
// Original Pixy AALDE includes A, left A and the spinning G finisher; its effect lists had been empty.
const pixy=read(root+'/weapons/EF_BeamDagger_Double_AALDE.json');pixy.weapon.meleeEffects=[['Cqb_Fire_1_Pink_R_S'],['Cqb_Fire_1_Pink_L_S'],['Cqb_Fire_1_Pink_R_S','Cqb_Fire_1_Pink_L_S'],[]];pixy.weapon.swingAnchor='weapon';const t=templates[pixy.weapon.template];for(const s of t.stages)if(s.clip==='Common_Melee_Double_G')Object.assign(s,{spinDegrees:-360,spinStart:.25,spinDuration:.36});save(root+'/weapons/'+pixy.id+'.json',pixy);report.pixy.push({id:pixy.id,status:'restored native small pink blade trails and spin'});
report.pixy.push({id:'EF_BeamDagger_Double_AALDF',status:'present'},{id:'EF_BeamDagger_Double_DG',status:'present'});
save(root+'/templates.json',templates);save('data/visual-effects.json',visual);save('data/ce-melee-audit.json',report);console.log({repaired:report.repaired,merged:Object.keys(remap).length,pixy:report.pixy});
