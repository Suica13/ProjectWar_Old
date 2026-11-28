// One radius contract shared by damage, targeting and impact warnings.
export function splashRadii(weapon,scale=2.6){
 const p=weapon.nativePayload||{},inner=(p.ProjectileExplosionRange||0)*scale;
 return {inner,outer:Math.max(inner,(p.ProjectileBlastRange||0)*scale)};
}
