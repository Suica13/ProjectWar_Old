import fs from 'node:fs';import path from 'node:path';import {projectWarAttributes} from '../public/armament-compiler.js';
const source='F:/ProjectGreed/assets',dst='public/assets',base='data/armaments';
const read=p=>JSON.parse(fs.readFileSync(p,'utf8')),save=(p,v)=>{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');};
const merge=(a,b)=>{const o=structuredClone(a||{});for(const[k,v]of Object.entries(b||{}))o[k]=v&&typeof v==='object'&&!Array.isArray(v)?merge(o[k],v):v;return o;};
const copy=(src,dest)=>{fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(src,dest);};
const definitions=read(source+'/weapons.json').definitions,effects=read(source+'/effects/effects.json'),runtime=read(dst+'/rgm79.json'),visual=read('data/visual-effects.json');
const tree=read('F:/ProjectGreed/shared/development-tree.json');
const treeCandidates=[...new Set(['EFSF','ZEON'].flatMap(f=>tree[f].filter(n=>n.era==='UC_0079_T1').flatMap(n=>n.unlocks)))];
const tagUnits=fs.readdirSync(source+'/units').filter(id=>{const p=source+'/units/'+id+'/unit.json';if(!fs.existsSync(p))return false;const u=read(p);return u.tags?.includes('0079T1')&&!u.formOnly&&!u.unitTags?.includes('MS')&&!/_ModeB$|_BPart$/.test(id);});
const candidates=[...new Set([...treeCandidates,...tagUnits])];
const names=Object.fromEntries(candidates.filter(id=>fs.existsSync(source+'/units/'+id+'/unit.json')&&!fs.existsSync(base+'/units/'+id+'.json')).map(id=>[id,read(source+'/units/'+id+'/unit.json').name]));
const report={era:'UC_0079_T1',added:[...new Set([...(fs.existsSync('data/armaments/0079-t1-completion.json')?read('data/armaments/0079-t1-completion.json').added:[]),...Object.keys(names)])],units:candidates.filter(id=>fs.existsSync(source+'/units/'+id+'/unit.json')),excludedNonBattleEntries:candidates.filter(id=>!fs.existsSync(source+'/units/'+id+'/unit.json'))};
for(const[id,name]of Object.entries(names)){
 const dir=source+'/units/'+id,unit=read(dir+'/unit.json'),native=unit.sourceStats,type=unit.unitTags?.includes('Ship')?'ship':unit.unitTags?.includes('Aircraft')?'aircraft':unit.unitTags?.some(t=>['Tank','Vehicle'].includes(t))?'tank':null;
 const animations={};for(const[k,file]of Object.entries(unit.animations||{}))animations[k]=read(path.resolve(dir,file));
 for(const file of Object.values(unit.materials.textures))copy(path.resolve(dir,file),path.resolve(dst,'units',id,file));
 for(const key of ['Common_Idle','OnMoving','OnMovingWalk','OnMovingReversing','Guard','Common_Dead','Common_Stun','Common_Daze','Common_Stagger'])animations[key]??={duration:1,bones:{}};
 const all=[];
 for(const[key,ref]of Object.entries(unit.weapons)){
  const w=merge(definitions[ref.ref],ref.overrides);for(const k of ref.remove||[])delete w[k];
  if(w.hidden||w.availability?.mergedInto||/_L$/.test(key)||w.type==='melee')continue;
  const p=w.nativePayload||{},timing=w.nativeTiming||{},steps=w.attack?.steps||[{shots:1,delay:0}],cycle=[];let time=0;
  for(const s of steps){time+=s.delay||0;for(let n=0;n<(s.shots||0);n++)cycle.push({time,barrel:s.muzzleIndex||0});}
  const count=Math.max(1,cycle.length),cooldown=timing.cooldown||2,speed=(p.ProjectileSpeed||60)*20,life=Math.max(.2,(p.ProjectileLife||20)/10);
  Object.assign(w,{id:key,name:w.name?.includes('\ufffd')?key:w.name,balanceTemplate:'native_vehicle',balanceStatus:'native',switchAnimation:false,continuousFirePose:false,changeHeldWeapon:false,clip:null,fireCycle:cycle,volley:{count,interval:.1},burst:{count,interval:.1,cooldown},energyMode:'free',energyCost:timing.energyPerEmission||0,infiniteAmmo:true,explicitLifetime:true,tuning:{magazine:0,reload:0,windup:0,switchTime:.1,interval:cooldown,speed,range:speed*life,lifetime:life},icon:'ui/weapon-icons/'+(w.category==='missile'?'Missile_1.png':w.category==='bomb'?'Grenade_2.png':w.category==='machine_gun'?'MG_1.png':'Bazooka_1.png')});
  // Native payload is the balance source, not ProjectGreed tactical multipliers.
  w.damageComponents=Object.fromEntries([['ShellDamage','shell'],['BeamDamage','beam'],['ShellAPDamage','shellAP'],['BeamAPDamage','beamAP']].filter(([k])=>p[k]).map(([k,v])=>[v,p[k]]));w.damagePerShot=Object.values(w.damageComponents).reduce((a,b)=>a+b,0);
  w.projectile??={};w.projectile.spreadDegrees=p.ProjectileSpread||0;w.projectile.spreadAngle=p.ProjectileSpread||0;w.accuracyDefaultsVersion=1;
  const mounts=w.muzzle?.mounts||[];const emitted={};for(const shot of cycle){const mount=shot.barrel;if(mounts[mount]?.alternatingOffsetX){shot.barrel+=mounts.length*((emitted[mount]||0)%2);emitted[mount]=(emitted[mount]||0)+1;}}
  if(w.category==='missile'){w.projectile.hp=100;w.projectile.homingTurnRate=2.8;w.lockSeconds=1;}
  if(type==='ship'&&/_AA$|_MG$/.test(key))w.turretSweep={degrees:35,duration:Math.max(1.8,time),cycles:1};
  if(w.category==='bomb'||w.projectile.motion==='bomb'){w.airBomb={gravity:50};w.category='bomb';delete w.projectile.groundTarget;}
  for(const file of [w.projectile.texture,w.sound?.file].filter(Boolean))copy(path.resolve(dir,file),path.resolve(dst,'units',id,file));
  const iconSource=source+'/ui/weapon-icons/'+path.basename(w.icon);if(fs.existsSync(iconSource))copy(iconSource,dst+'/'+w.icon);else w.icon='ui/weapon-icons/Grenade_2.png';
  for(const k of [w.hitEffect,...(w.muzzleEffects||[])].filter(Boolean)){const e=effects[k];if(!e)continue;visual.effects[k]??={...e,duration:e.duration??(e.endFrame-e.startFrame+1)/e.fps};copy(source+'/effects/'+e.texture,dst+'/effects/'+e.texture);for(const s of e.sounds||[])copy(path.resolve(source,'effects',s.file),path.resolve(dst,'effects',s.file));}
  all.push(w);
 }
 const primary=all.filter(w=>!(/_MG$|_AA$|_AMS$/.test(w.id)||w.airBomb)),secondary=all.filter(w=>!primary.includes(w));if(!primary.length&&secondary.length)primary.push(secondary.shift());if(!primary.length)primary.push(structuredClone(read(base+'/weapons/Empty.json').weapon));
 if(type==='ship')secondary.sort((a,b)=>Number(!!b.turretSweep)-Number(!!a.turretSweep));
 const empty=structuredClone(read(base+'/weapons/Empty.json').weapon),weapons=[empty,primary[0],secondary[0]||empty,...primary.slice(1),...secondary.slice(1)],main=[1,...primary.slice(1).map((_,i)=>3+i)],sub=secondary.map((_,i)=>i===0?2:1+primary.length+i);
 const kits=[{id:'standard',name:'标准装备',cost:0}];
 const mobility={...structuredClone(runtime.unit.mobility),moveSpeed:native.walkSpeed||.6,boostSpeed:native.boostSpeed||1.15,moveRotateSpeed:(native.turnSpeed||1)*180/Math.PI,boostRotateSpeed:(native.turnSpeed||1)*180/Math.PI,moveSideSpeedModifier:1,moveBackSpeedModifier:1,boostSideSpeedModifier:1,boostBackSpeedModifier:1,shield:{},worldScale:240};
 if(type)unit.vehicleController={type,turrets:unit.stats.visualTurrets||unit.stats.modules||[],flightHeight:type==='aircraft'?30:0,inertia:type==='ship'?1.2:type==='aircraft'?.25:.15};
 unit.name=name;unit.stats={hp:native.hp,en:native.enBeforeReduction||unit.stats.en,cost:Math.max(25,Math.round((native.unitLevel||250)/100)*25),adaptability:native.adaptability||unit.stats.adaptability};unit.boostCapacity=115;unit.mobility=mobility;unit.combatRole='general';unit.balanceSource='BattleUniverse';unit.balanceStatus='native';unit.rig={version:1,space:'legacy-model',animationSpace:'legacy-model'};unit.shield={hp:0};unit.weaponKits=kits;unit.presentation={...unit.presentation,movement:type};
 const config={unit:id,wip:true,allowedWeapons:[],handheldSlots:{},fixedSlots:{0:'Empty'},kitMelee:{},kits,kitSlots:{standard:1},kitMainSlots:{standard:main},kitSecondarySlots:{standard:sub},actions:[],attributes:projectWarAttributes({name,stats:unit.stats,defenses:unit.defenses,duel:{boostRecoverSpeed:25,boostOverHeatRecoverSpeed:35},boostCapacity:type==='tank'?0:115,combatRole:'general'}),mobility};
 for(let slot=1;slot<weapons.length;slot++){const w=weapons[slot];if(w.disabled){config.fixedSlots[slot]='Empty';continue;}w.slot=sub.includes(slot)?'secondary':'primary';const key=fs.existsSync(base+'/weapons/'+w.id+'.json')?w.id+'@'+id:w.id;const mountType=sub.includes(slot)?'fixed':'handheld';config[mountType==='fixed'?'fixedSlots':'handheldSlots'][slot]=key;if(mountType==='handheld')config.allowedWeapons.push(key);save(base+'/weapons/'+key+'.json',{id:key,name:w.name,sourceUnit:id,mountType,compatibleUnits:[id],weapon:w,presentation:{layers:[],textures:{},animations:{}}});}
 save(dst+'/units/'+id+'/source-unit.json',read(dir+'/unit.json'));save(base+'/units/'+id+'.json',config);save(base+'/profiles/'+id+'.json',{layers:unit.layers,materials:unit.materials.textures,animations,originalSlots:config.handheldSlots,originalKitMelee:{},originalKitSlots:config.kitSlots,originalKitMainSlots:config.kitMainSlots,originalKits:kits});
 const model={unit,animations:{},weapons:[],skills:[],kitSlots:config.kitSlots,kitMainSlots:config.kitMainSlots,kitMelee:{}};save(base+'/roster/'+id+'.json',model);delete runtime.roster[id];console.log(id,all.length,'weapons',type);
}
save(dst+'/rgm79.json',runtime);save('data/visual-effects.json',visual);

save('data/armaments/0079-t1-completion.json',report);
