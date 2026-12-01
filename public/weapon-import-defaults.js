// Import-time defaults only: once initialized, each weapon remains independently editable.
export function importTemplateKey(w){
 if(w.disabled||w.type==='melee'||w.chargeSeconds||w.projectile?.tether||w.mortar)return null;
 if(w.category==='machine_gun'&&(w.muzzle?.bone==='Head'||w.muzzle?.mounts?.some(m=>m.bone==='Head')))return 'head_vulcan_burst';
 if(w.category==='cannon'&&w.type!=='beam'&&w.muzzle?.mounts?.length===2&&w.muzzle.mounts.every(m=>m.bone))return 'cannon_shoulder_pair';
 if(/ArmGL/.test(w.id))return 'arm_grenade';
 if(w.category==='he_machine_gun'||/120mmMG_AntiAir/.test(w.id||''))return 'ZN_120mmMG_AntiAir';
 if(w.category==='machine_gun')return 'EF_100mmMG';
 if(w.type==='beam'&&['beam_rifle','beam_gun','bazooka','cannon'].includes(w.category))return 'EF_GroundTypeBeamRifle';
 if(w.category==='missile')return 'EF_GroundTypeMissileLauncher';
 if(w.category==='bazooka')return 'EF_GroundTypeBazooka';
 if(w.category==='cannon')return 'EF_180mmCannon';
 return null;
}
export function initializeWeaponDefaults(entry,defaults){
 const w=entry.weapon;
 initializeArtilleryCost(entry);
 if(/^Common_Push/.test(w.id)){w.actionWeapon=true;w.infiniteAmmo=true;w.tuning={magazine:0,reload:0,interval:3,windup:0,speed:0,damage:0,switchTime:.1,...w.tuning};}

 const clean=name=>typeof name==='string'?name.replace(/\s*Lv\.?\s*1(?!\d)/gi,'').trim():name;
 entry.name=clean(entry.name);w.name=clean(w.name);for(const locale of Object.values(w.localization||{}))if(locale.name)locale.name=clean(locale.name);
 if(w.balanceTemplate||!defaults)return false;
 const key=importTemplateKey(w),base=defaults.weapons[key];if(!base)return false;
 const wireSeconds=w.projectile?.wireSeconds;
 const smallBeamTexture=w.category==='beam_gun'?w.projectile?.texture:null;
 const smallBeamTrail=w.category==='beam_gun'?structuredClone(w.projectile?.trail):null;
 const smallBeamHit=w.category==='beam_gun'?w.hitEffect:null;
 for(const field of defaults.fields){if(field==='sound')continue;delete w[field];if(base[field]!==undefined)w[field]=structuredClone(base[field]);}
 if(wireSeconds)w.projectile.wireSeconds=wireSeconds;
 if(smallBeamTexture&&w.projectile)w.projectile.texture=smallBeamTexture;
 if(smallBeamTrail&&w.projectile)w.projectile.trail=smallBeamTrail;
 if(smallBeamHit)w.hitEffect=smallBeamHit;
 // Gun geometry and native animation remain attached to this individual model.
 if(entry.mountType==='fixed')w.tuning.switchTime=.1;
 if(w.category==='cannon'&&w.type!=='beam'&&entry.mountType==='fixed')w.projectile.groundTarget=true;
 if(w.category==='missile')restoreNativeMissileCycle(entry);
 w.balanceTemplate=key;w.balanceStatus='template';
 return true;
}

export function restoreNativeMissileCycle(entry){
 const w=entry.weapon;let time=0;const shots=[];
 for(const s of w.attack?.steps||[]){time+=s.delay||0;for(let i=0;i<(s.shots||0);i++)shots.push({time,barrel:s.muzzleIndex||0});}
 if(!shots.length)return;
 const start=shots[0].time;w.fireCycle=shots.map(s=>({...s,time:s.time-start}));
 const count=shots.length,interval=count>1?(shots.at(-1).time-start)/(count-1):.1;
 w.volley={count,interval,schedule:structuredClone(w.fireCycle)};
 w.burst={count,interval,cooldown:Math.max(w.tuning.interval,shots.at(-1).time-start+interval)};
 w.tuning.magazine=count*(entry.mountType==='handheld'?1:3);w.nativeMissileCycle=true;
}

// Count physical barrels, not barrage rounds or duplicate helper turrets.
export function twinArtillery(entry){
 const w=entry.weapon,kind=w.parameters?.kind;
 if(/Class/.test(entry.sourceUnit||'')||w.type==='beam')return false;
 const mortar=!!w.mortar||w.category==='mortar'||/^Common_Mortar/.test(w.id||'');
 const shoulder=kind==='shoulder_cannon'||w.category==='cannon'&&entry.mountType==='fixed';
 if(!mortar&&!shoulder)return false;
 if(/(?:DoubleCannon|MortarDouble)/.test(w.id||''))return true;
 const barrels=(w.source?.barrels||[]).filter(b=>!/Fake/i.test(b.id||''));
 if(new Set(barrels.map(b=>`${b.x||0},${b.y||0}`)).size>=2)return true;
 const mounts=w.muzzle?.mounts||[w.muzzle].filter(Boolean),positions=new Set();
 for(const m of mounts){const p=m.offset||m.point||{};positions.add(`${p.x||0},${p.y||0}`);if(m.alternatingOffsetX)positions.add(`${(p.x||0)+m.alternatingOffsetX},${p.y||0}`);}
 return positions.size>=2;
}
export function initializeArtilleryCost(entry){
 const w=entry.weapon;
 if(w.artilleryCostImportVersion===1||!twinArtillery(entry))return false;
 w.costIncrement=100;w.artilleryCostImportVersion=1;
 if(Object.hasOwn(w.editorOverrides||{},'costIncrement'))w.editorOverrides.costIncrement=100;
 return true;
}
