// Shared ProjectWar presentation and behavior. Mounts, native damage and attack
// animations remain on the individual weapon; editor overrides apply last.
const copy=v=>structuredClone(v);
export function applyWeaponFamilyDefaults(armory){
 const reference=id=>armory.weapons[id]?.weapon;
 const mg=reference('EF_90mmMG'),vulcan=reference('Common_DoubleVulcan_MS'),rocket=reference('EF_HypeBazooka'),missile=reference('EF_RX_77_2_MS'),cannon=reference('Common_DoubleCannon'),rifle=reference('EF_RX_78_1_BR'),gun=reference('EF_BeamSprayGun');
 const refs={mg:copy(mg),vulcan:copy(vulcan),rocket:copy(rocket),missile:copy(missile),cannon:copy(cannon),rifle:copy(rifle),gun:copy(gun)};
 const canonical=new Map(Object.entries(armory.weapons).filter(([key])=>!key.includes('@')).map(([,e])=>[e.weapon.id,copy(e.weapon)]));
 for(const entry of Object.values(armory.weapons)){
  const w=entry.weapon,p=w.projectile;
  if(w.balanceTemplate||w.disabled||!p||w.type==='melee'||p.tether||w.flame||/Flamethrower/.test(w.id))continue;
  // Same weapon on another model uses the established tuning, never its old
  // placeholder tuning. Keep its attachment, animation, payload and native cycle.
  const base=canonical.get(w.id);
  if(base&&base!==w){
   for(const k of ['heat','chargeSeconds','chargeEffect','chargeFullEffect','chargeSound','chargeFullSound','lockSeconds'])if(base[k]!==undefined)w[k]=copy(base[k]);
  }
  let ref;
  if(w.type==='beam'){
   ref=(w.category==='beam_gun'||w.category==='beam_shotgun')?refs.gun:refs.rifle;
   const yellow=/Yellow/.test(p.texture||'');
   p.trail=copy(ref.projectile.trail);
   p.trail.texture=p.trail.texture.replace(/Pink|Yellow/g,yellow?'Yellow':'Pink');
   p.trail.color=yellow?'#ffe16b':'#ff78c7';
   // Preserve native beam sizes and colored muzzle / impact variants.
   w.heat={...copy(ref.heat),...w.heat,recovery:ref.heat.recovery,overheatRecovery:ref.heat.overheatRecovery};
   if(['beam_rifle','beam_gun'].includes(w.category)&&!w.chargeSeconds){w.heat.perShot=30;w.tuning.interval=.75;}
   if(w.chargeSeconds&&base?.chargeSeconds){w.tuning.interval=base.tuning.interval;w.heat=copy(base.heat||w.heat);}
   w.energyMode='heat';w.infiniteAmmo=true;w.energyCost=w.en??w.energyCost;w.reloadEnergy=0;w.tuning.magazine=0;w.tuning.reload=0;
   if(['beam_rifle','beam_gun'].includes(w.category))w.fireMode=w.chargeSeconds?'charge':'semi';
  }else if(w.category==='machine_gun'){
   ref=/Vulcan/.test(w.id)?refs.vulcan:refs.mg;
   p.trail=copy(ref.projectile.trail);p.alpha=1;
   if(/Vulcan/.test(w.id)){p.lengthScale=.5;p.scale=ref.projectile.scale;}
   w.tuning.interval=.13;w.fireMode='auto';
  }else if(w.category==='bazooka'){
   ref=refs.rocket;p.trail=copy(ref.projectile.trail);p.scale=1.15;
   w.tuning.interval=1;w.fireMode='semi';
  }else if(w.category==='missile'){
   ref=refs.missile;p.trail=copy(ref.projectile.trail);
   p.homingTurnRate=ref.projectile.homingTurnRate;
   w.lockSeconds=base?.lockSeconds??1;
   w.tuning.speed=Math.min(w.tuning.speed,refs.missile.tuning.speed);
  }else if(['cannon','mortar'].includes(w.category)){
   ref=refs.cannon;p.texture=ref.projectile.texture;
   p.trail=copy(ref.projectile.trail);p.scale=ref.projectile.scale;p.alpha=ref.projectile.alpha;p.tracer=true;
   p.groundTarget=w.category==='mortar'||entry.mountType!=='handheld';
  }else if(['shell_shotgun','sniper'].includes(w.category)){
   ref=refs.mg;p.trail=copy(ref.projectile.trail);p.alpha=1;
  }
  if(ref){
   // Keep native muzzle multiplicity and impact size when already specified.
   if(!w.muzzleEffects?.length)w.muzzleEffects=copy(ref.muzzleEffects);
   if(!w.hitEffect)w.hitEffect=ref.hitEffect;
   if(!p.texture)p.texture=ref.projectile.texture;
   w.presentationFamily=w.type==='beam'?'beam':w.category;
  }
 }
 return armory;
}
