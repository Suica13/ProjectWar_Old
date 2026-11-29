import fs from 'node:fs';import path from 'node:path';
const root=path.resolve(import.meta.dirname,'..'),dir=path.join(root,'data/armaments');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
const files=sub=>Object.fromEntries(fs.readdirSync(path.join(dir,sub)).filter(f=>f.endsWith('.json')).map(f=>[f.slice(0,-5),read(path.join(dir,sub,f))]));
const weapons=files('weapons'),profiles=files('profiles'),units=files('units'),copy=structuredClone;
const base=k=>k.split('@')[0].replace(/_Lv\d+/g,'').replace(/_Burst3$/,'');
function signature(k,e){const w=e.weapon;return JSON.stringify([base(k),w.level||1,/Burst3/.test(k)?'burst3':w.parameters?.kind||w.fireMode||'',e.mountType,w.clip||'',w.template?.startsWith('melee_')?w.template:'',w.type,path.basename(w.projectile?.texture||''),w.projectile?.wireSeconds||0,w.chargeSeconds||0,w.projectile?.tether?true:false,(w.fireCycle||[]).map(s=>s.barrel),w.meleeEffects||[]]);}
const groups=new Map();for(const[k,e]of Object.entries(weapons)){const sig=signature(k,e);if(!groups.has(sig))groups.set(sig,[]);groups.get(sig).push(k);}
const aliases={},result={},used=new Set(),sources={};
const safe=s=>s.replace(/[^a-zA-Z0-9_]/g,'_');
for(const keys of groups.values()){
 // Existing public entries are authoritative, especially edited balance values.
 const native=keys.filter(k=>!k.includes('@'));const chosen=native[0]||keys[0],entry=copy(weapons[chosen]);let key=chosen;
 if(!native.length){const w=entry.weapon;key=base(chosen)+(w.level>1?'_Lv'+w.level:'')+(/Burst3/.test(chosen)?'_Burst3':'');if(weapons[key]||used.has(key))key+='_'+safe(w.clip||w.template||'Variant');let n=2,stem=key;while(weapons[key]||used.has(key))key=stem+'_'+n++;}
 // Do not merge two existing public identities; only remove imported @ duplicates.
 for(const k of native.slice(1)){result[k]=copy(weapons[k]);used.add(k);sources[k]=k;}
 entry.id=key;entry.compatibleUnits=[...new Set(keys.flatMap(k=>weapons[k].compatibleUnits||[]))];result[key]=entry;used.add(key);sources[key]=chosen;
 for(const old of keys)if(old!==key&&old.includes('@'))aliases[old]=key;
}
const resolve=k=>aliases[k]||k;
const presentationFields=['clip','attack','muzzle','displayIndex','readyDisplayIndex','changeHeldWeapon','requiredParts','shotClips','nativeTiming','sourceName','source','levelSource','slot'];
const rewrite=(v,from,to)=>typeof v==='string'?(v===from?to:v):Array.isArray(v)?v.map(x=>rewrite(x,from,to)):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,x])=>[k,rewrite(x,from,to)])):v;
// Keep model-specific geometry outside the shared weapon balance definitions.
for(const[id,p]of Object.entries(profiles)){
 const c=units[id],refs=new Set([...Object.values(c.handheldSlots),...Object.values(c.fixedSlots),...Object.values(c.kitMelee),...(c.actions||[]),...Object.values(p.originalSlots),...Object.values(p.originalKitMelee),...Object.values(c.kitEquipment||{}).flat().map(r=>r.key)]);
 p.weaponAdapters??={};
 for(const old of refs){const key=resolve(old),e=weapons[old],canonical=result[key];if(!e||!canonical)continue;
 if(old!==sources[key]){const presentation=copy(e.presentation);for(const l of presentation.layers)if(l.visibleWhen?.heldWeapon)l.visibleWhen.heldWeapon=rewrite(l.visibleWhen.heldWeapon,e.weapon.id,canonical.weapon.id);const adapter={presentation,weapon:Object.fromEntries(presentationFields.filter(k=>e.weapon[k]!==undefined).map(k=>[k,rewrite(copy(e.weapon[k]),e.weapon.id,canonical.weapon.id)]))};
  if(e.mountType==='handheld')delete adapter.weapon;
  if(p.weaponAdapters[key]&&JSON.stringify(p.weaponAdapters[key])!==JSON.stringify(adapter))throw Error('Conflicting adapters '+id+'/'+key);
  p.weaponAdapters[key]=adapter;
 }
 }
 for(const field of ['originalSlots','originalKitMelee'])p[field]=Object.fromEntries(Object.entries(p[field]).map(([k,v])=>[k,resolve(v)]));
}
function migrateRows(rows){if(!rows)return rows;const seen=new Set();return rows.map(r=>({...r,key:resolve(r.key)})).filter(r=>{if(seen.has(r.key))return false;seen.add(r.key);return true;});}
for(const c of Object.values(units)){
 for(const field of ['handheldSlots','fixedSlots','kitMelee'])c[field]=Object.fromEntries(Object.entries(c[field]).map(([k,v])=>[k,resolve(v)]));
 for(const field of ['allowedWeapons','actions'])if(c[field])c[field]=[...new Set(c[field].map(resolve))];
 for(const field of ['mainWeaponSlots'])if(c[field])for(const k of Object.keys(c[field]))c[field][k]=[...new Set(c[field][k].map(resolve))];
 if(c.kitEquipment)for(const k of Object.keys(c.kitEquipment))c.kitEquipment[k]=migrateRows(c.kitEquipment[k]);
 if(c.acquisitionPreset)c.acquisitionPreset=migrateRows(c.acquisitionPreset);
 for(const p of c.aiPresets||[])p.rows=migrateRows(p.rows);
}
const summary={before:Object.keys(weapons).length,after:Object.keys(result).length,removed:Object.keys(aliases).length,remainingAt:Object.keys(result).filter(k=>k.includes('@')).length};
console.log(JSON.stringify(summary));
if(process.argv.includes('--apply')&&!Object.keys(aliases).length){console.log('Already consolidated; existing aliases retained.');process.exit(0);}
if(process.argv.includes('--apply')){
 const backup=path.join(root,'tmp','armory-before-consolidation-'+Date.now());fs.mkdirSync(backup,{recursive:true});for(const sub of ['weapons','units','profiles'])fs.cpSync(path.join(dir,sub),path.join(backup,sub),{recursive:true});
 const write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
 for(const[sub,values]of [['weapons',result],['units',units],['profiles',profiles]])for(const[k,v]of Object.entries(values))write(path.join(dir,sub,k+'.json'),v);
 for(const key of Object.keys(aliases)){const target=path.resolve(dir,'weapons',key+'.json');if(!target.startsWith(path.resolve(dir,'weapons')+path.sep))throw Error('Unsafe removal');fs.unlinkSync(target);}
 write(path.join(dir,'aliases.json'),aliases);write(path.join(backup,'migration.json'),{summary,aliases,sources});console.log('Backup: '+backup);
}else fs.writeFileSync(path.join(root,'tmp/armory-consolidation-preview.json'),JSON.stringify({summary,aliases,sources},null,2));
