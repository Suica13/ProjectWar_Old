import {unitData} from './catalog.js';import {muzzlePosition} from './skeleton.js';import {mapRayContact,nearestBuildingPoint} from './battle-map.js';
export function updateFlame(world,p,dt){
 const owner=world.actors.get(p.owner),data=unitData(world.data,p),weapon=data.weapons[p.slot],spec=weapon.flame;
 if(!owner||owner.hp<=0||owner.stun||owner.guarding){p.life=0;return;}
 const muzzle=muzzlePosition(world.data,owner,p.slot,world.time);p.x=muzzle.x;p.y=muzzle.y;p.angle=owner.angle;p.elevation=owner.elevation||0;p.life-=dt;
 const count=Math.min(spec.pulses,Math.ceil((spec.duration-p.life)/(spec.duration/spec.pulses)));
 while(p.pulses<count){p.pulses++;if(world.localPilotId)continue;
 for(const target of world.actors.values()){
  if(target.hp<=0||!world.enemy(owner,target))continue;
  const dx=target.x-p.x,dy=target.y-p.y,distance=Math.hypot(dx,dy),angle=Math.atan2(dy,dx),delta=Math.atan2(Math.sin(angle-p.angle),Math.cos(angle-p.angle));
  if(distance>spec.range+25||Math.abs(delta)>spec.halfAngle+Math.atan2(25,Math.max(1,distance))||Math.abs((target.elevation||0)-p.elevation)>60)continue;
  if(mapRayContact(world.map,p.x,p.y,target.x,target.y).t<1)continue;
  const modifier=p.hits[target.id]?weapon.nativePayload.ProjectileAttackTimesDamageModifier||.5:1;p.hits[target.id]=true;
  world.damage(target,owner,{...weapon,areaDamage:true,damageComponents:Object.fromEntries(Object.entries(weapon.damageComponents).map(([k,v])=>[k,v*modifier])),hitEffect:null},p.angle);
 }
 for(const building of world.map?.obstacles||[]){if(building.hp===0)continue;const point=nearestBuildingPoint(building,p.x,p.y),dx=point.x-p.x,dy=point.y-p.y,angle=Math.atan2(dy,dx),delta=Math.atan2(Math.sin(angle-p.angle),Math.cos(angle-p.angle));if(Math.hypot(dx,dy)>spec.range||Math.abs(delta)>spec.halfAngle)continue;const contact=mapRayContact(world.map,p.x,p.y,point.x,point.y);if(contact.obstacle&&contact.obstacle!==building)continue;world.damageBuilding(building,owner,weapon,.5,point);}
 }
}
