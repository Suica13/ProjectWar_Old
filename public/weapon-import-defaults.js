// Import-time defaults only: once initialized, each weapon remains independently editable.
export function importTemplateKey(w){
 if(w.disabled||w.type==='melee'||w.chargeSeconds||w.projectile?.tether||w.mortar)return null;
 if(w.category==='machine_gun'&&w.muzzle?.bone==='Head')return 'head_vulcan_burst';
 if(w.category==='cannon'&&w.type!=='beam'&&w.muzzle?.mounts?.length===2&&w.muzzle.mounts.every(m=>m.bone))return 'cannon_shoulder_pair';
 if(w.category==='machine_gun')return 'EF_100mmMG';
 if(w.type==='beam'&&['beam_rifle','beam_gun','bazooka','cannon'].includes(w.category))return 'EF_GroundTypeBeamRifle';
 if(w.category==='missile')return 'EF_GroundTypeMissileLauncher';
 if(w.category==='bazooka')return 'EF_GroundTypeBazooka';
 if(w.category==='cannon')return 'EF_180mmCannon';
 return null;
}
export function initializeWeaponDefaults(entry,defaults){
 const w=entry.weapon;if(w.balanceTemplate||!defaults)return false;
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
 w.balanceTemplate=key;w.balanceStatus='template';
 return true;
}
