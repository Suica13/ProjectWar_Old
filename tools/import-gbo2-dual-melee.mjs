import fs from 'node:fs';import path from 'node:path';import {readArmory} from './build-armaments.mjs';
const root='data/armaments',source='E:/RustedWarfare_Reunion/mods/GundamWars_BattleOperation2_V5',armory=readArmory(),clone=structuredClone;
const bones={arm1:'Pelvis',arm2:'Body',arm3:'LeftArm',arm4:'RightArm',arm5:'LeftShoulder',arm6:'RightShoulder',arm10:'LeftWeapon',arm11:'RightWeapon',arm19:'Head',arm20:'Eye',leg17:'LeftFoot',leg18:'LeftLeg',leg19:'RightFoot',leg20:'RightLeg'};
const animations={};
function animation(suffix){const name='Common_Melee_'+suffix;if(animations[name])return animations[name];const file=`Template/Unit/Animation/Cqb/${name}.gw`,raw=fs.readFileSync(path.join(source,file),'utf8'),section=raw.split(`[animation_${name}]`)[1]?.split(/\r?\n\[/)[0];if(!section)throw Error('Missing native animation '+name);const scale=Number(section.match(/KeyframeTimeScale:\s*([\d.]+)/)?.[1]||1),curves={};let duration=0;
 for(const match of section.matchAll(/(arm\d+|leg\d+)_([\d.]+)s:\s*\{([^}]+)\}/g)){const bone=bones[match[1]];if(!bone)continue;const time=Number(match[2])*scale;duration=Math.max(duration,time);for(const p of match[3].matchAll(/(\w+)\s*:\s*(-?[\d.]+)/g)){curves[bone]??={};(curves[bone][p[1]]??=[]).push([time,Number(p[2])]);}}
 for(const fields of Object.values(curves))for(const points of Object.values(fields))points.sort((a,b)=>a[0]-b[0]);if(!duration)throw Error('Empty animation '+name);return animations[name]={duration,curves,source:file};}

const save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const patterns={DA:['Double_A'],BBLDG:['B','B_L','Double_G'],DHDHL:['Double_H','Double_H_L'],DHDHLDB:['Double_H','Double_H_L','Double_B'],DG:['Double_G']};
const report={source:'GundamWars_BattleOperation2_V5',unitSource:'MSZ-006A1_TestColor',added:[],existing:[],notes:['Double_DE already uses Double_G; do not duplicate that saber variant.']};
for(const[pattern,sequence]of Object.entries(patterns))for(const level of [1,2]){
 const dagger=pattern==='DG',id=(dagger?'EF_BeamDagger_Double_':'GBO2_EF_BeamSaber_Double_')+pattern+(level>1?'_Lv'+level:'');
 if(armory.weapons[id]){report.existing.push(id);continue;}
 const sourceName='EF_BeamSaber_Double_'+pattern+(level>1?'_Lv'+level:''),baseFile=source+'/Units/BattleUnits/Weapon/Cqb/EF_BeamSaber_Double_'+pattern+'.gw',levelFile=source+'/Units/BattleUnits/Weapon/Cqb/'+sourceName+'.gw';
 const raw=fs.readFileSync(baseFile,'utf8'),stats=(fs.existsSync(levelFile)?fs.readFileSync(levelFile,'utf8'):'')+'\n'+raw;
 const e=clone(armory.weapons[dagger?'EF_BeamDagger_Double_AALDF':'EF_BeamSaber_Double_DBDF']),w=e.weapon;
 e.id=w.id=id;e.name=w.name=(dagger?'光束匕首':'光束军刀')+'_双持_'+pattern+' Lv'+level;w.localization={zh:{name:e.name}};e.sharedMelee=true;e.sourceUnit=dagger?'RX_78XX':null;e.mountType='handheld';delete e.compatibleUnits;delete e.libraryVariant;delete e.meleeVariant;delete e.nativeBalanceSource;
 for(const k of ['combos','editorOverrides','duel','damageProfile','availability'])delete w[k];w.slot='primary';w.level=level;
 const number=k=>+(stats.match(new RegExp('(?:^|[\\s|=])'+k+':\\s*([\\d.]+)','m'))?.[1]||0);
 w.damageComponents={melee:number('CqbDamage')*2.5,meleeBeam:number('CqbBeamDamage')*2.5};w.damagePerShot=Object.values(w.damageComponents).reduce((a,b)=>a+b,0);w.nativePayload={DpDamage:number('DpDamage')};
 const key='melee_gbo2_double_'+pattern,stages=sequence.map((suffix,i)=>{const anim=animation(suffix),windup=suffix==='Double_H'?.35:suffix==='Double_H_L'||suffix==='Double_B'?.3:.25;return {...(suffix==='Double_G'?{spinDegrees:-360,spinStart:.25,spinDuration:.36}:{}),clip:'Common_Melee_'+suffix,sourceWindup:windup,hitStart:windup,hitEnd:windup+(suffix==='Double_G'?.36:.3),playbackRate:1,animationDuration:anim.duration,strikes:suffix==='Double_G'?8:suffix.startsWith('Double_H')?3:suffix==='Double_B'?4:2};});
 armory.templates[key]={type:'melee',stages};w.template=key;w.clip=stages[0].clip;w.attack={startAnimation:w.clip,steps:[]};w.meleeEffects=[];e.presentation.animations={};
 for(const[suffix,i]of sequence.map((s,i)=>[s,i])){const stage=stages[i],type=suffix.includes('B')?2:1,sides=suffix==='Double_G'||suffix==='Double_B'||suffix==='Double_A'?['R','L']:suffix.endsWith('_L')?['L']:['R'],fx=sides.map(side=>'Cqb_Fire_'+type+'_Pink_'+side+(dagger?'_S':''));w.meleeEffects.push(fx);w.attack.steps.push({animation:stage.clip,delay:0},{weaponDisplayIndex:w.displayIndex||1,delay:0},{shots:stage.strikes,delay:stage.sourceWindup,swingEffects:fx});e.presentation.animations[stage.clip]=animation(suffix);}
 for(const l of e.presentation.layers){l.visibleWhen={...l.visibleWhen,heldWeapon:id};delete l.visibleWhen.kit;}
 e.nativeMeleeSource={mod:'BattleOperation2',source:sourceName+'.gw',animations:sequence,adaptation:dagger?'Double_G applied to Pixy beam daggers':'Shared native dual-blade branch'};
 save(root+'/weapons/'+id+'.json',e);report.added.push(id);
 if(dagger){const c=armory.units.RX_78XX;c.allowedWeapons.push(id);c.mainWeaponSlots??={};(c.mainWeaponSlots[0]??=[]).push(id);let slot=0;while(c.handheldSlots[slot]||c.fixedSlots[slot])slot++;c.handheldSlots[slot]=id;save(root+'/units/RX_78XX.json',c);}
}
for(const level of [1,2]){const suffix=level===2?'_Lv2':'',base='GBO2_EF_BeamSaber_Double_DHDHLDB'+suffix,id='GBO2_EF_BeamSaber_Double_DHDHLDB_Blue'+suffix;
 const file=root+'/weapons/'+id+'.json';if(fs.existsSync(file))continue;const e=JSON.parse(fs.readFileSync(root+'/weapons/'+base+'.json')),donor=armory.weapons['EF_BeamSaber_Double_DBDF_Blue'+suffix];e.id=e.weapon.id=id;e.name=e.weapon.name='光束军刀_双持_DHDHLDB 蓝色 Lv'+level;e.weapon.localization={zh:{name:e.name}};e.presentation.layers=clone(donor.presentation.layers);e.presentation.textures=clone(donor.presentation.textures);for(const l of e.presentation.layers)l.visibleWhen={...l.visibleWhen,heldWeapon:id};e.weapon.meleeEffects=e.weapon.meleeEffects.map(fx=>fx.map(f=>f.replace('Pink','Blue')));for(const step of e.weapon.attack.steps)if(step.swingEffects)step.swingEffects=step.swingEffects.map(f=>f.replace('Pink','Blue'));save(file,e);report.added.push(id);}
save(root+'/templates.json',armory.templates);save('data/gbo2-dual-melee-audit.json',report);console.log(report);
