// Select by native identity, never by the first weapon with a matching broad category.
export function referenceWeaponKey(w){
 const id=w.id||'',c=w.category;
 if(/^Common_Push/.test(id))return 'Common_Push_A';
 if(w.type==='melee'||w.disabled||w.airBomb||c==='bomb'||c==='nuke')return null;
 if(c==='sniper')return w.type==='beam'?'EF_LongRangeBeamSniperRifle':'ZN_135mmAntiShipSniper';
 if(/Shotgun/.test(id)||c==='shell_shotgun')return 'ZN_Shotgun';
 if(c==='grenade_launcher'||/ArmGL|_GL$/.test(id))return 'Common_ArmGL';
 if(w.type==='beam')return c==='beam_gun'?'EF_BeamSprayGun':'EF_GroundTypeBeamRifle';
 if(c==='missile'||/MSL?(?:_L)?$|AntiShipMS/.test(id))return 'EF_GroundTypeMissileLauncher';
 if(c==='bazooka')return 'EF_GroundTypeBazooka';
 if(c==='cannon'||/Railgun|Railgun_\d|Railgun_[LR]|LinearGun/.test(id))return 'EF_180mmCannon';
 if(/Vulcan/.test(id)&&(w.muzzle?.bone==='Head'||w.muzzle?.mounts?.some(m=>m.bone==='Head')))return 'Common_DoubleVulcan_MS';
 if(c==='he_machine_gun'||/120mmMG_AntiAir/.test(id))return 'ZN_120mmMG_AntiAir';
 if(c==='machine_gun'||/DoubleGun|Minigun/.test(id))return 'EF_100mmMG';
 return 'Common_ArmGL';
}
export function alignReferenceWeapon(entry,reference){
 const w=entry.weapon,r=reference.weapon;
 const fields=['damagePerShot','damageComponents','damageProfile','nativePayload','tuning','energyMode','energyCost','reloadEnergy','infiniteAmmo','heat','fireMode','pellets','volley','burst','fireCycle','lockSeconds','parameters','fullCharge','chargeSeconds','explosionDamage','explosionDp','explosionDamageComponents','shotHold','explicitLifetime','accuracyDefaultsVersion','template','balanceTemplate','presentationFamily','icon'];
 for(const k of fields){delete w[k];if(r[k]!==undefined)w[k]=structuredClone(r[k]);}
 const nativeProjectile=w.projectile;
 if(r.projectile)w.projectile={...structuredClone(r.projectile),...(nativeProjectile?.texture?{texture:nativeProjectile.texture}:{}),...(nativeProjectile?.rotation!=null?{rotation:nativeProjectile.rotation}:{})};
 if(w.projectile?.trail&&nativeProjectile?.texture){const color=/Yellow/.test(nativeProjectile.texture)?'#ffe16b':/Green/.test(nativeProjectile.texture)?'#70ec93':/Blue/.test(nativeProjectile.texture)?'#70bfff':null;if(color)w.projectile.trail.color=color;}
 w.balanceStatus='reference';w.balanceReference=reference.id;
 // The explicit profile must agree with parameter damage; it is applied last.
 return entry;
}
