import {isSniper} from './sniper-scope.js';
// Degrees are maximum deviation on either side of the aim direction.
export function initializeAccuracy(w){
 if(w.accuracyDefaultsVersion===1||w.disabled||w.type==='melee'||!w.projectile||w.projectile.tether||w.flame)return;
 const p=w.projectile;let spread;
 if(w.mortar){w.mortar.radius=(w.mortar.radius||150)*1.5;spread=Math.atan(w.mortar.radius/(w.mortar.range||3200))*180/Math.PI;}
 else if(isSniper(w)){spread=15;p.scopedSpreadAngle=2;w.tuning.speed=(w.parameters?.speed??w.tuning.speed)*2;if(w.parameters)w.parameters.speed=w.tuning.speed;}
 else if(w.category==='missile'){spread=6;p.lockedSpreadAngle=3;}
 else if(w.category==='cannon')spread=10;
 else if(w.category==='beam_rifle')spread=3;
 else if(w.category==='beam_gun')spread=5;
 else if(['he_machine_gun','machine_gun','bazooka','shell_shotgun','beam_shotgun','other'].includes(w.category))spread=5;
 if(spread!==undefined){p.spreadAngle=spread;if(w.parameters)w.parameters.spread=spread;if(w.chargeSeconds){if(w.fullCharge)w.fullCharge.spread=spread;if(w.parameters)w.parameters.spread2=spread;}}
 w.accuracyDefaultsVersion=1;
}
export function shotSpreadDegrees(w,{scoped=false,guided=false,full=false}={}){
 if(isSniper(w)&&scoped)return w.projectile?.scopedSpreadAngle??2;
 if(w.category==='missile'&&guided)return w.projectile?.lockedSpreadAngle??3;
 return (full?w.fullCharge?.spread:undefined)??w.projectile?.spreadAngle??w.duel?.spreadAngle??0;
}
export function seededUnit(seed){const n=Math.sin(seed*127.1)*43758.5453;return n-Math.floor(n);}
export function mortarOffset(seed,radius){const angle=seededUnit(seed)*Math.PI*2,r=Math.sqrt(seededUnit(seed+19.19))*radius;return {x:Math.cos(angle)*r,y:Math.sin(angle)*r};}
