import {applyRepair} from './repair-state.js';
import {baseZoneRadius} from './map-markers.js';
import {mapBases} from './deployment-points.js';
export function prepareHeadquarters(map){
 if(!map||map.headquartersReady)return map;
 map.headquartersReady=true;map.obstacles??=[];map.sprites??=[];
 for(const b of mapBases(map)){
 const id='hq-'+b.id,size=540;
 // The HQ occupies the base centre; deployed units may leave its rooftop.
 const x=b.x,y=b.y;
 map.obstacles.push({id,x,y,width:378,height:378,angle:0,hp:1e12,headquarters:true,owner:b.owner});
 map.sprites=map.sprites.filter(s=>!(s.atlasCell===15&&s.x===b.x&&s.y===b.y));
 map.sprites.push({file:'maps/pvp/hq.png',x,y,width:size,height:size,pivotX:.5,pivotY:.5,angle:0,buildingId:id});
 }
 return map;
}
export function buildingAcceptsWeapon(b,w,team){
 if(b.headquarters)return b.owner!==team;
 if(b.material==='tree')return w.type!=='melee'&&!w.skill&&!(w.nativePayload?.ProjectileExplosionRange>0)&&!(w.nativePayload?.ProjectileBlastRange>0);
 return true;
}

const recoveryBases=new WeakMap();
function basesForTick(world){let cached=recoveryBases.get(world);if(!cached||cached.time!==world.time||cached.map!==world.map){cached={time:world.time,map:world.map,bases:mapBases(world.map)};recoveryBases.set(world,cached);}return cached.bases;}
// Recovery is authoritative, including energy credits reconciled with pilot-owned EN.
export function recoverAtHeadquarters(world,a,unit,dt){
 if(world.localPilotId)return;
 const i=a.input||{};let busy=a.clientControlled&&a.hqActiveInput||Math.hypot(i.x||0,i.y||0)>.01||i.boost||i.fire||i.secondary||i.skill||a.boosting&&a.moving||a.attack||a.artillery||a.clash||a.charging||a.secondaryCharging||a.primaryRemaining||a.secondaryRemaining;
 if(!busy)for(const slot in a.lastShot){const t=a.lastShot[slot];if(Number.isFinite(t)&&t>=world.time-dt-1e-8){busy=true;break;}}
 const epoch=String(a.deployedAt)+':'+a.unitId;
 if(a.hqRecoveryEpoch!==epoch){a.hqRecoveryEpoch=epoch;a.hqIdleSeconds=0;}
 if(busy||!(a.hp>0)||a.awaitingSortie||a.entryActive){a.hqIdleSeconds=0;return;}
 const inRange=basesForTick(world).some(b=>b.owner===a.team&&Math.hypot(a.x-b.x,a.y-b.y)<=baseZoneRadius(world.map,b));
 if(!inRange){a.hqIdleSeconds=0;return;}
 const previous=a.hqIdleSeconds||0;a.hqIdleSeconds=previous+dt;
 const active=Math.max(0,a.hqIdleSeconds-3)-Math.max(0,previous-3);
 if(!active)return;
 const restored=applyRepair(a,unit,{hp:unit.stats.hp*.05*active,en:unit.stats.en*.1*active},world.time);
 a.hqEnergyGranted=(a.hqEnergyGranted||0)+restored.en;
}
