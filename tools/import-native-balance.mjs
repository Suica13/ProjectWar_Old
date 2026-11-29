import {projectWarAttributes} from '../public/armament-compiler.js';
﻿import fs from 'node:fs';
import path from 'node:path';
const root='data/armaments',greed='F:/ProjectGreed/assets',mod='E:/RustedWarfare_Reunion/mods/units';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const defs=read(greed+'/weapons.json').definitions;
const merge=(a,b)=>{const out=structuredClone(a||{});for(const[k,v]of Object.entries(b||{}))out[k]=v&&typeof v==='object'&&!Array.isArray(v)?merge(out[k],v):v;return out;};
let units=0,weapons=0;
for(const file of fs.readdirSync(root+'/units')){
 const p=root+'/units/'+file,c=read(p),u=read(`${greed}/units/${c.unit}/unit.json`),native=fs.readFileSync(path.join(mod,u.source),'utf8');
 const direct=native.match(/^maxHp\s*:\s*(\d+(?:\.\d+)?)/m);
 const hp=direct?Number(direct[1]):u.sourceStats?.hp;
 if(!(hp>0))throw Error('Missing native HP '+c.unit);
 c.attributes.stats.hp=hp;delete c.attributes.durabilityImportVersion;c.attributes=projectWarAttributes(c.attributes);c.nativeBalanceSource={file:u.source,hp};write(p,c);units++;
}
for(const file of fs.readdirSync(root+'/weapons')){
 const p=root+'/weapons/'+file,e=read(p),w=e.weapon;if(e.mountType==='empty')continue;
 const u=read(`${greed}/units/${e.sourceUnit}/unit.json`),ref=u.weapons[w.id];
 let native=ref?(ref.ref?merge(defs[ref.ref],ref.overrides):ref):Object.values(defs).find(x=>x.sourceName===w.id);
 if(!native)throw Error('Missing native weapon '+file);
 const payload=native.nativePayload||{},components={};
 for(const [key,type]of [['BeamDamage','beam'],['ShellDamage','shell'],['CqbDamage','melee'],['CqbBeamDamage','meleeBeam'],['CqbShellDamage','meleeShell'],['BeamAPDamage','beamAP'],['ShellAPDamage','shellAP'],['CqbAPDamage','meleeAP']])if(payload[key]>0)components[type]=payload[key];
 if(!Object.keys(components).length)Object.assign(components,native.damageComponents||{});
 if(!Object.keys(components).length)throw Error('Missing native damage '+file);
 w.damageComponents=components;w.damagePerShot=Object.values(components).reduce((a,b)=>a+b,0);
 for(const [key,type]of [['BeamDamage','beam'],['ShellDamage','shell'],['CqbDamage','melee'],['CqbBeamDamage','meleeBeam'],['CqbShellDamage','meleeShell'],['BeamAPDamage','beamAP'],['ShellAPDamage','shellAP'],['CqbAPDamage','meleeAP']]){if(payload[key]!=null)w.nativePayload[key]=payload[key];}
 for(const combo of w.combos||[]){combo.beamDamage=components.beam||0;combo.shellDamage=components.shell||0;combo.cqbDamage=components.melee||0;}
 e.nativeBalanceSource={file:native.nativeTiming?.source||native.levelSource,damageComponents:components};
 write(p,e);weapons++;
}
console.log({units,weapons});
