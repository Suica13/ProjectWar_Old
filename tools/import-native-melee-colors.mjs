import fs from 'node:fs';import path from 'node:path';
const mod='E:/RustedWarfare_Reunion/mods/units/GW_BattleUniverse_DLC_0079',dir='data/armaments/weapons';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const visual=read('data/visual-effects.json'),runtime=read('public/assets/rgm79.json');let weapons=0,effects=0;
for(const file of fs.readdirSync(dir)){
 const e=read(dir+'/'+file);if(!e.sharedMelee||!e.meleeVariant?.color)continue;
 if(e.id.startsWith('EF_BeamSaber')){
  const name='EF_BeamSaber'+(e.meleeVariant.color==='Pink'?'':'_'+e.meleeVariant.color)+'.png';
  const src=mod+'/Units/BattleUnits/Weapon/Cqb/Image/'+name,dest='weapons/shared-melee/'+name;
  fs.mkdirSync('public/assets/weapons/shared-melee',{recursive:true});fs.copyFileSync(src,'public/assets/'+dest);
  const dimensions=fs.readFileSync(src);if(dimensions.readUInt32BE(16)%5)throw Error('Invalid saber sheet '+name);
  for(const l of e.presentation.layers){delete l.hueRotate;l.texture=name;}
  e.presentation.textures={[name]:dest};save(dir+'/'+file,e);weapons++;
 }
 for(const id of new Set(e.weapon.meleeEffects.flat())){
  if(!/Pink|Yellow|Green|Blue/.test(id))continue;
  const base=id.replace(/_S$/,''),relative='Resource/Image/Fx/Weapon/Cqb/Common/'+base+'.gw',file=mod+'/'+relative;if(!fs.existsSync(file))continue;
  const text=fs.readFileSync(file,'utf8'),match=text.match(new RegExp('\\[effect_'+base+'\\]([\\s\\S]*?)(?=\\n\\[|$)'));if(!match)continue;
  const props=Object.fromEntries(match[1].split(/\r?\n/).map(l=>l.match(/^([^:]+):\s*(.*)$/)).filter(Boolean).map(m=>[m[1].trim(),m[2].trim()]));
  const textureSource=props.image.replace(/^ROOT:[\\/]*/,'').replaceAll('\\','/'),name=path.basename(textureSource),texture='textures/'+name;
  fs.copyFileSync(mod+'/'+textureSource,'public/assets/effects/'+texture);
  const num=(k,f)=>props[k]===undefined?f:Number(props[k]),previous=visual.effects[id]||runtime.effects[id]||{};
  visual.effects[id]={...previous,texture,frames:num('total_frames',1),startFrame:num('animateFrameStart',0),endFrame:num('animateFrameEnd',0),fps:num('animateFrameSpeed',.3)*60,scaleFrom:num('scaleFrom',1),scaleTo:num('scaleTo',1),alpha:num('alpha',1),rotation:num('dirOffset',90),offset:{x:num('xOffsetRelative',0),y:num('yOffsetRelative',0)},drift:num('ySpeedRelative',0)*60,sounds:[],source:relative};
  const fx=visual.effects[id];fx.duration=(fx.endFrame-fx.startFrame+1)/fx.fps;delete fx.hueRotate;delete fx.mirrorX;
  if(id.endsWith('_S')){const section=text.match(new RegExp('\\[effect_'+id+'\\]([\\s\\S]*?)(?=\\n\\[|$)'));for(const k of ['scaleFrom','scaleTo']){const value=section?.[1].match(new RegExp(k+':\\s*([0-9.]+)'));if(value)fx[k]=Number(value[1]);}}
  effects++;
 }
}
save('data/visual-effects.json',visual);console.log({nativeSaberWeapons:weapons,nativeEffectBindings:effects});
