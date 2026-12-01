import fs from 'node:fs';import path from 'node:path';
const root='F:/ProjectGreed/assets',mod='E:/RustedWarfare_Reunion/mods/GundamWars_BattleOperation2_V5',read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),runtime=read('public/assets/rgm79.json'),effects=read(root+'/effects/effects.json'),out={units:{},effects:{}};
const copy=(src,dst)=>{fs.mkdirSync(path.dirname('public/assets/'+dst),{recursive:true});fs.copyFileSync(src,'public/assets/'+dst);return dst;};
for(const m of [runtime,...Object.values(runtime.roster)]){
 const source=read(root+'/units/'+m.unit.id+'/unit.json'),list=[];
 for(const skill of source.skills||[]){
  if(!['flight','overdrive','overboost','fullboost'].includes(skill.type))continue;
  const a={id:skill.id,type:skill.type,name:skill.name,effect:skill.effect,sound:{...skill.sound,file:copy(path.resolve(root+'/units/'+m.unit.id,skill.sound.file),'sounds/'+path.basename(skill.sound.file))},key:skill.type==='flight'?'G':'F'};
  if(effects[a.effect]){out.effects[a.effect]={...effects[a.effect],duration:(effects[a.effect].endFrame-effects[a.effect].startFrame+1)/effects[a.effect].fps};copy(root+'/effects/'+effects[a.effect].texture,'effects/'+effects[a.effect].texture);}
  if(a.type==='overdrive'){
   const form=read(root+'/units/'+skill.formUnitId+'/unit.json');
   Object.assign(a,{minHp:.15,heal:.25,hpDrain:skill.id==='EXAM'?.015:.02,stopHp:.1,cooldown:50,startDuration:source.animations.Common_System_A?read(path.resolve(root+'/units/'+m.unit.id,source.animations.Common_System_A)).duration:1.2,speedMultiplier:form.stats.speed/source.stats.speed,attackBonus:{melee:(form.attackBonuses.melee||0)-(source.attackBonuses.melee||0),shooting:(form.attackBonuses.shooting||0)-(source.attackBonuses.shooting||0)},form:{layers:[],textures:{}}});
   for(const layer of form.layers){const original=m.unit.layers.find(l=>l.name===layer.name);if(!original||/System_Red/.test(layer.name))continue;const file=form.materials.textures[layer.texture];if(!file)continue;const texture='System_'+layer.texture;a.form.textures[texture]='@/'+copy(path.resolve(root+'/units/'+skill.formUnitId,file),'units/'+m.unit.id+'/system/'+path.basename(file));a.form.layers.push({name:layer.name,texture});}
   a.icon=copy(mod+'/Resource/Image/Units/Button/Skill/'+skill.id+'.png','ui/abilities/'+skill.id+'.png');
  }else if(a.type==='flight')Object.assign(a,{height:30,heatPerSecond:12,cooldown:.5,icon:copy(mod+'/Resource/Image/Units/Button/Skill/FlyMode.png','ui/abilities/FlyMode.png')});
  else Object.assign(a,{duration:a.type==='fullboost'?12:10,cooldown:a.type==='fullboost'?90:30,enCost:a.type==='fullboost'?100:0,speedMultiplier:a.type==='fullboost'?1.2:1.35,hpDrain:a.type==='overboost'?.02:0,icon:copy(mod+'/Resource/Image/Units/Button/Skill/OverBoost.png','ui/abilities/OverBoost.png')});
  list.push(a);
 }
 if(list.length)out.units[m.unit.id]=list;
}
for(const [id,file,frames,scale] of [['System_Red_Bot','System_Red_Bot_1.png',5,1.25],['System_Red_Top','System_Red_Top_1.png',5,1.25]]){copy(mod+'/Resource/Image/Fx/System/Image/'+file,'effects/textures/'+file);out.effects[id]={texture:'textures/'+file,frames,startFrame:0,endFrame:frames-1,fps:3,scaleFrom:scale,scaleTo:scale,alpha:.7,rotation:0,offset:{x:0,y:0},sounds:[],duration:frames/3};}
copy('E:/RustedWarfare_Reunion/mods/units/GW_BattleUniverse_DLC_0079/Resource/Image/Fx/Unit/Image/Boost_FlyHover_1.png','effects/textures/Boost_FlyHover_1.png');out.effects.Flight_Hover={texture:'textures/Boost_FlyHover_1.png',frames:10,startFrame:0,endFrame:9,fps:30,scaleFrom:1.75,scaleTo:1.75,alpha:.35,rotation:0,offset:{x:0,y:0},sounds:[],duration:10/30};
for(const e of Object.values(out.effects))e.drift??=0;for(const list of Object.values(out.units))for(const a of list)if(a.type!=='flight')a.duration=60;
for(const id of ['EMS_10','EMS_10_1'])for(const a of out.units[id]||[])if(a.type==='overboost')Object.assign(a,{duration:15,hpDrain:0,boostConsumptionMultiplier:.25,selfDestruct:{shellDamage:6000,radius:150,dp:500}});
fs.writeFileSync('data/unit-abilities.json',JSON.stringify(out,null,2)+'\n');console.log(Object.keys(out.units));

await import('./import-transformations.mjs');
