import {resolveWeaponTemplates} from './weapon-templates.mjs';
﻿import fs from 'node:fs';
const root='data/armaments',read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const entries=fs.readdirSync(root+'/weapons').map(f=>[f,read(root+'/weapons/'+f)]);
const animations={};for(const file of fs.readdirSync(root+'/profiles'))Object.assign(animations,read(root+'/profiles/'+file).animations);
for(const[,e]of entries)Object.assign(animations,e.presentation.animations);
const templates={meleeDefaults:read(root+'/templates.json').meleeDefaults};
for(const[file,e]of entries){const w=e.weapon;if(w.type!=='melee'||e.mountType==='action'||e.mountType==='empty')continue;
 const stages=[];let stage=null,elapsed=0;
 for(const step of w.attack?.steps||[]){elapsed+=step.delay||0;if(step.animation){stage={clip:step.animation,start:elapsed,strikes:0,swingEffects:[]};stages.push(stage);}if(step.shots){if(!stage){stage={clip:w.clip,start:0,strikes:0,swingEffects:[]};stages.push(stage);}stage.sourceWindup??=elapsed-stage.start;stage.strikes+=step.shots;stage.swingEffects.push(...step.swingEffects||[]);}}
 const hits=stages.filter(s=>s.strikes);if(!hits.length)throw Error('No melee stages '+file);
 const key='melee_'+hits.map(s=>s.clip.replace('Common_Melee_','')).join('_');
 if(!templates[key])templates[key]={type:'melee',stages:hits.map(s=>{const clip=animations[s.clip];if(!clip)throw Error('Missing animation '+s.clip);return{clip:s.clip,sourceWindup:s.sourceWindup,hitStart:s.clip==='Common_Melee_A'&&hits.length===1?.24:.2,hitEnd:s.clip==='Common_Melee_A'&&hits.length===1?.44:.4,playbackRate:1.25,animationDuration:Math.max(.45,.2+(clip.duration-s.sourceWindup)/1.25),strikes:s.strikes};})};
 for(const [i,stage]of hits.entries()){
  const shared=templates[key].stages[i];shared.sourceWindup=Math.max(shared.sourceWindup,stage.sourceWindup);
  shared.animationDuration=Math.max(.45,shared.hitStart+(animations[stage.clip].duration-shared.sourceWindup)/shared.playbackRate);
 }
 w.template=key;w.meleeEffects=hits.map(s=>s.swingEffects);delete w.combos;
 for(const s of hits)e.presentation.animations[s.clip]=animations[s.clip];
 fs.writeFileSync(root+'/weapons/'+file,JSON.stringify(e,null,2)+'\n');
}
fs.writeFileSync(root+'/templates.json',JSON.stringify(templates,null,2)+'\n');console.log(Object.keys(templates));

resolveWeaponTemplates({templates,weapons:Object.fromEntries(entries)});
for(const [file,entry]of entries){if(entry.weapon.template?.startsWith('melee_'))delete entry.weapon.combos;fs.writeFileSync(root+'/weapons/'+file,JSON.stringify(entry,null,2)+'\n');}
