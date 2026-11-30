import {hasFiniteMagazine,secondarySlots} from './catalog.js';
export function weaponAimRings(model,a){
 const rings=[];for(const [slot,secondary]of [[a.slot,false],[a.secondarySlot,true]]){
  if(secondary&&(a.secondaryEnabled===false||!secondarySlots(model,a.kit).includes(slot)))continue;
  const w=model.weapons[slot];if(!w||(!w.lockSeconds&&!w.chargeSeconds))continue;
  const charge=!!w.chargeSeconds,progress=Math.max(0,Math.min(1,charge?(secondary?a.secondaryChargeElapsed||0:a.chargeElapsed||0)/w.chargeSeconds:secondary?a.secondaryLockProgress||0:a.missileLockProgress||0));
  rings.push({slot,secondary,progress,empty:hasFiniteMagazine(w)&&(a.ammo?.[slot]??0)<=0,target:secondary?a.secondaryLockTarget:a.missileLockTarget,radius:(110-65*progress)*(secondary?.8:1)});
 }return rings;
}
export function drawWeaponAimRings(ctx,model,a,point,time){for(const r of weaponAimRings(model,a)){
 ctx.save();ctx.lineWidth=r.progress>=1&&!r.empty?3:2;ctx.strokeStyle=r.empty?'#ffffff':r.progress>=1?'#ff6262':r.target?'#f6d463':'#76e5a1';
 if(r.progress<1||r.empty){ctx.setLineDash([12,9]);ctx.lineDashOffset=-time*45;}
 ctx.beginPath();ctx.arc(point.x,point.y,r.radius,0,Math.PI*2);ctx.stroke();ctx.restore();
}}
