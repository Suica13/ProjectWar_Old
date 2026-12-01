// Keep presentation aligned after templates and editor overrides are resolved.
export function alignBeamPresentation(w){
 if(w.type==='beam'&&/Yellow/i.test(w.projectile?.texture||'')){
  w.muzzleEffects=['Beam_Fire_1_Yellow'];w.hitEffect='Beam_Hit_2_Yellow';
 }
 return w;
}
