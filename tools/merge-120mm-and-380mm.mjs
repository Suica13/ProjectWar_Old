import fs from 'node:fs';import path from 'node:path';
const root=path.resolve('data/armaments'),read=p=>JSON.parse(fs.readFileSync(p,'utf8')),save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
const aliases=read(path.join(root,'aliases.json')),merges={'ZN_360mmBazooka_Common_Shoot_A':'ZN_380mmBazooka'};
for(const [from,to]of [['ZN_120mmMG_L','ZN_120mmMG'],['ZN_120mmMG_L_Burst3','ZN_120mmMG_Burst3'],['ZN_120mmMG_L_Lv2','ZN_120mmMG_Lv2'],['ZN_120mmMG_L_Lv2_Burst3','ZN_120mmMG_Lv2_Burst3']])merges[from]=to;
const load=sub=>Object.fromEntries(fs.readdirSync(path.join(root,sub)).filter(f=>f.endsWith('.json')).map(f=>[f.slice(0,-5),read(path.join(root,sub,f))]));
const weapons=load('weapons'),units=load('units'),profiles=load('profiles');
const resolve=v=>merges[v]||v;
function rewrite(v){if(typeof v==='string')return v.startsWith('weapon:')?'weapon:'+resolve(v.slice(7)):resolve(v);if(Array.isArray(v)){const a=v.map(rewrite);if(a.every(x=>typeof x==='string'))return [...new Set(a)];if(a.every(x=>x&&typeof x==='object'&&x.key&&x.role)){const seen=new Set();return a.map(r=>{if(seen.has(r.key))return {...r,key:`Reserved_${r.role}_${r.order}`};seen.add(r.key);return r;});}return a;}if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[resolve(k),rewrite(x)]));return v;}
const visualFields=['clip','attack','muzzle','displayIndex','readyDisplayIndex','changeHeldWeapon','requiredParts','shotClips','switchAnimation'];
for(const [id,profile]of Object.entries(profiles)){
 const config=units[id];profile.weaponAdapters??={};
 for(const [old,key]of Object.entries(merges)){
  const e=weapons[old];if(!e||!JSON.stringify(config).includes('"'+old+'"')&&!Object.values(profile.originalSlots||{}).includes(old))continue;
  const adapter=profile.weaponAdapters[old],presentation=structuredClone(adapter?.presentation||e.presentation),weapon={...e.weapon,...adapter?.weapon};
  // Balance comes exclusively from the surviving entry; retain model-specific grip and animation.
  profile.weaponAdapters[key]={presentation,weapon:Object.fromEntries(visualFields.filter(k=>weapon[k]!==undefined).map(k=>[k,structuredClone(weapon[k])]))};
  const oldId=e.weapon.id,newId=weapons[key].weapon.id;
  const replaceId=v=>typeof v==='string'?(v===oldId?newId:v):Array.isArray(v)?v.map(replaceId):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,replaceId(x)])):v;
  profile.weaponAdapters[key]=replaceId(profile.weaponAdapters[key]);delete profile.weaponAdapters[old];
 }
}
for(const [sub,items]of [['units',units],['profiles',profiles],['shields',load('shields')]])for(const [id,value]of Object.entries(items)){const file=path.join(root,sub,id+'.json'),next=rewrite(value);if(JSON.stringify(next)!==JSON.stringify(read(file)))save(file,next);}
for(const [key,e]of Object.entries(weapons))if(!merges[key]){const next=rewrite(e);if(JSON.stringify(next)!==JSON.stringify(e))save(path.join(root,'weapons',key+'.json'),next);}
for(const key of Object.keys(aliases))aliases[key]=resolve(aliases[key]);Object.assign(aliases,merges);save(path.join(root,'aliases.json'),aliases);
const archive=path.resolve('tmp/merged-weapon-definitions');fs.mkdirSync(archive,{recursive:true});
for(const key of Object.keys(merges)){const file=path.resolve(root,'weapons',key+'.json');if(path.dirname(file)!==path.join(root,'weapons'))throw Error('Invalid weapon path');if(fs.existsSync(file)){fs.copyFileSync(file,path.join(archive,key+'.json'));fs.unlinkSync(file);}}
console.log('Merged identities:',merges);
