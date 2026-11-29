import fs from 'node:fs';import path from 'node:path';import {transform} from '../public/skeleton.js';
const dir=path.resolve('data/armaments/weapons'),data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));let changed=0;
for(const file of fs.readdirSync(dir).filter(f=>f.endsWith('.json'))){const entry=JSON.parse(fs.readFileSync(path.join(dir,file))),w=entry.weapon;
 if(entry.mountType!=='handheld'||w.type==='melee'||!w.muzzle)continue;
 const layers=entry.presentation.layers.filter(l=>!/_NotUsing/.test(l.name)&&l.visibleWhen?.weaponDisplayIndex?.not==null);
 if(!layers.length)continue; // Thrown grenades and remote weapons have no held sprite.
 const model=data.unit.id===entry.sourceUnit?data:data.roster[entry.sourceUnit];if(!model)throw Error('Missing source rig '+entry.sourceUnit);
 let touched=false;const convert=m=>{if(m.layer)return m;const origin=transform(model.unit,{bone:m.bone||'Body',offset:m.offset||{x:0,y:0}},0,{});
 const candidates=layers.map(l=>({l,t:transform(model.unit,l,0,{})})).sort((a,b)=>Math.hypot(a.t.x-origin.x,a.t.y-origin.y)-Math.hypot(b.t.x-origin.x,b.t.y-origin.y));
 const {l,t}=candidates[0],dx=origin.x-t.x,dy=origin.y-t.y;const point={x:(Math.cos(t.rotation)*dx+Math.sin(t.rotation)*dy)/t.scaleX,y:(-Math.sin(t.rotation)*dx+Math.cos(t.rotation)*dy)/t.scaleY};touched=true;return {layer:l.name,point};};
 w.muzzle=w.muzzle.mounts?{...w.muzzle,mounts:w.muzzle.mounts.map(convert)}:convert(w.muzzle);
 if(touched){fs.writeFileSync(path.join(dir,file),JSON.stringify(entry,null,2)+'\n');changed++;}
}console.log('Converted handheld muzzle definitions: '+changed);
