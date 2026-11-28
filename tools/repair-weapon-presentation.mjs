import fs from 'node:fs';import {meleeDisplayIndices} from './weapon-templates.mjs';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,'')),save=(p,o)=>fs.writeFileSync(p,JSON.stringify(o,null,2)+'\n');let added=0,corrected=0;
for(const file of fs.readdirSync('data/armaments/weapons')){
 const path='data/armaments/weapons/'+file,e=read(path),w=e.weapon;if(e.mountType!=='handheld')continue;
 const profile=read('data/armaments/profiles/'+e.sourceUnit+'.json'),textures=new Set(Object.keys(e.presentation.textures)),indices=new Set([w.displayIndex??(w.type==='melee'?1:0),...meleeDisplayIndices(w)]);
 for(const source of profile.layers){const index=source.visibleWhen?.weaponDisplayIndex;if(!textures.has(source.texture)||!indices.has(index)||e.presentation.layers.some(l=>l.name===source.name))continue;e.presentation.layers.push(structuredClone(source));added++;}
 for(const layer of e.presentation.layers){const index=layer.visibleWhen?.weaponDisplayIndex;if(indices.has(index)&&!/_NotUsing/.test(layer.name)){layer.visibleWhen.heldWeapon=w.id;}
  else if(/_NotUsing/.test(layer.name)&&layer.visibleWhen?.heldWeapon===w.id){delete layer.visibleWhen.heldWeapon;corrected++;}
 }
 save(path,e);
}
console.log({addedStageLayers:added,correctedHolsteredLayers:corrected});
