import fs from 'node:fs';
import path from 'node:path';
import {buildArmaments} from './build-armaments.mjs';
const source='E:/RustedWarfare_Reunion/mods/GundamWars_BattleOperation2_V5';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const save=(p,v)=>{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');};
const runtime=read('public/assets/rgm79.json'),abilities=read('data/unit-abilities.json');
for(const [native,base,names] of [['MS-06T','MS_06F',['扎古训练型','Zaku Trainer','ザク・トレーナー']],['RGM-79T','RGM_79_E',['吉姆训练型','GM Trainer','ジム・トレーナー']]]){
 const id=native.replaceAll('-','_'),dir=`${source}/Units/BattleUnits/${native}/Image`,dest=`public/assets/units/${id}/textures`;
 fs.mkdirSync(dest,{recursive:true});
 for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.png')))fs.copyFileSync(path.join(dir,file),path.join(dest,file.replaceAll('-','_')));
 const config=read(`data/armaments/units/${base}.json`),profile=read(`data/armaments/profiles/${base}.json`),model=structuredClone(runtime.roster[base]);
 config.unit=id;config.attributes.name=names[0];config.wip=true;
 const rename={};
 for(const [key,file] of Object.entries(profile.materials)){
  let target=key.startsWith(base+'_')?key.replace(base,id):null;
  if(target&&!fs.existsSync(path.join(dest,target)))target=target.replace('_Head_1_Close','_Head_1');
  if(target&&fs.existsSync(path.join(dest,target))){rename[key]=target;delete profile.materials[key];profile.materials[target]='textures/'+target;}
  else if(!file.startsWith('@/'))profile.materials[key]=path.posix.relative(`units/${id}`,path.posix.normalize(`units/${base}/${file}`));
 }
 for(const l of profile.layers)if(rename[l.texture])l.texture=rename[l.texture];
 model.unit.id=model.unit.code=id;model.unit.name=names[0];model.unit.description='';model.unit.localization=Object.fromEntries(['zh','en','ja'].map((lang,i)=>[lang,{name:names[i],description:''}]));
 model.unit.source={mod:'BattleOperation2',unit:native,referenceUnit:base};
 model.unit.materials.textures=profile.materials;model.unit.layers=profile.layers;
 model.weapons=[];model.skills=[];model.animations={};
 save(`data/armaments/units/${id}.json`,config);save(`data/armaments/profiles/${id}.json`,profile);save(`data/armaments/roster/${id}.json`,model);
 abilities.units[id]=structuredClone(abilities.units[base]||[]);
 for(const file of fs.readdirSync('data/armaments/weapons')){const p='data/armaments/weapons/'+file,e=read(p);if(e.compatibleUnits?.includes(base)&&!e.compatibleUnits.includes(id)){e.compatibleUnits.push(id);save(p,e);}}
 console.log(`${native} -> ${id}: ${base}`);
}
save('data/unit-abilities.json',abilities);buildArmaments();
await import('./build-trainer-icons.mjs');buildArmaments();
