import fs from 'node:fs';import path from 'node:path';
const root='F:/ProjectGreed/assets',read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),out=read('data/unit-abilities.json'),effects=read(root+'/effects/effects.json');
const copy=(src,dst)=>{fs.mkdirSync(path.dirname('public/assets/'+dst),{recursive:true});fs.copyFileSync(src,'public/assets/'+dst);return dst;};
for(const file of fs.readdirSync('data/armaments/units')){const id=file.slice(0,-5),source=read(root+'/units/'+id+'/unit.json'),skill=source.skills?.find(s=>s.type==='transform');if(!skill)continue;
 const formId=skill.source.unitId,form=read(root+'/units/'+formId+'/unit.json'),textures={},layers=structuredClone(form.layers);
 for(const[key,file]of Object.entries(form.materials.textures))textures['Transform_'+key]='@/'+copy(path.resolve(root+'/units/'+formId,file),'units/'+id+'/transform/'+path.basename(file));
 for(const layer of layers)layer.texture='Transform_'+layer.texture;
 const ability={id:skill.id,type:'transform',name:skill.name,key:'T',cooldown:.5,deploymentMode:!!skill.deploymentMode,effect:skill.effect,sound:{...skill.sound,file:copy(path.resolve(root+'/units/'+id,skill.sound.file),'sounds/'+path.basename(skill.sound.file))},form:{id:formId,skeleton:form.skeleton,layers,textures,animations:Object.fromEntries(Object.entries(form.animations).map(([key,file])=>[key,read(path.resolve(root+'/units/'+formId,file))])),weaponIds:Object.keys(form.weapons),speedMultiplier:skill.deploymentMode?0:form.sourceStats.walkSpeed/source.sourceStats.walkSpeed,boostMultiplier:skill.deploymentMode?0:form.sourceStats.boostSpeed/source.sourceStats.boostSpeed,turnMultiplier:form.sourceStats.turnSpeed/source.sourceStats.turnSpeed}};
 out.units[id]=[...(out.units[id]||[]).filter(s=>s.type!=='transform'),ability];
 if(effects[skill.effect]){out.effects[skill.effect]={...effects[skill.effect],drift:0,duration:(effects[skill.effect].endFrame-effects[skill.effect].startFrame+1)/effects[skill.effect].fps};copy(root+'/effects/'+effects[skill.effect].texture,'effects/'+effects[skill.effect].texture);}
 console.log(id,formId);
}
fs.writeFileSync('data/unit-abilities.json',JSON.stringify(out,null,2)+'\n');
