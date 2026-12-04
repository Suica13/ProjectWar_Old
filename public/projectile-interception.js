import {SpatialGrid} from './spatial-grid.js';
import {unitData} from './catalog.js';
import {interceptionClass} from './weapon-parameters.js';
import {mapRayHit} from './battle-map.js';
import {TUNING} from './simulation.js';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Per-world scratch storage. Missile queries select candidates; original shot
// order and swept collision checks still determine which projectile hits first.
export class ProjectileInterception {
 constructor(){this.missiles=[];this.allowed=new Set();this.missileClasses=new Map();this.interceptors=new Map();this.pairs=new Map();this.grids=new Map();this.nearby=[];}
 resolve(world,dt){
    // Relative swept segments catch fast vulcan rounds crossing a moving missile.
    const {missiles:interceptableMissiles,allowed,missileClasses,interceptors,pairs}=this;
    interceptableMissiles.length=0;allowed.clear();missileClasses.clear();interceptors.clear();pairs.clear();
    for(const p of world.projectiles)if(p.hp>0&&p.life>0)interceptableMissiles.push(p);
    for(const grid of this.grids.values())grid.clear();
    if(!interceptableMissiles.length)return;
    // Missiles query compatible projectile classes. Resolve pairs in projectile
    // order afterward to preserve kills, equal-distance ties and fallback targets.
    for(const missile of interceptableMissiles){
      const weapon=unitData(world.data,missile).weapons[missile.slot];
      const classes=weapon.projectile?.interceptedBy??['melee','vulcan'];
      missileClasses.set(missile,classes);for(const kind of classes)allowed.add(kind);
    }
    if(allowed.size)for(const bullet of world.projectiles){
      if(bullet.life<=0||bullet.mine||bullet.flame)continue;
      const weapon=unitData(world.data,bullet).weapons[bullet.slot],kind=interceptionClass(weapon);
      if(!allowed.has(kind))continue;
      const shooter=world.actors.get(bullet.owner);if(!shooter)continue;
      const vx=Math.cos(bullet.angle)*bullet.speed,vy=Math.sin(bullet.angle)*bullet.speed,bx=vx*dt,by=vy*dt;
      interceptors.set(bullet,{weapon,shooter,bx,by,vx,vy});
      let grid=this.grids.get(kind);if(!grid){grid=new SpatialGrid(256);this.grids.set(kind,grid);}
      grid.insert(bullet,Math.min(bullet.x,bullet.x+bx),Math.min(bullet.y,bullet.y+by),Math.max(bullet.x,bullet.x+bx),Math.max(bullet.y,bullet.y+by));
    }
    for(const missile of interceptableMissiles){
      const owner=world.actors.get(missile.owner);if(!owner)continue;
      const vx=Math.cos(missile.angle)*missile.speed,vy=Math.sin(missile.angle)*missile.speed,ex=missile.x+vx*dt,ey=missile.y+vy*dt;
      for(const kind of new Set(missileClasses.get(missile))){
        const grid=this.grids.get(kind);if(!grid)continue;
        for(const bullet of grid.query(Math.min(missile.x,ex)-30,Math.min(missile.y,ey)-30,Math.max(missile.x,ex)+30,Math.max(missile.y,ey)+30,this.nearby)){
          const info=interceptors.get(bullet);if(!world.enemy(info.shooter,owner))continue;
          const dx=(info.vx-vx)*dt,dy=(info.vy-vy)*dt,x=bullet.x-missile.x,y=bullet.y-missile.y;
          const t=clamp(-(x*dx+y*dy)/(dx*dx+dy*dy||1),0,1);
          if(Math.hypot(x+dx*t,y+dy*t)>=30)continue;
          let candidates=pairs.get(bullet);if(!candidates){candidates=[];pairs.set(bullet,candidates);}candidates.push({missile,t});
        }
      }
    }
    for(const bullet of pairs.size?world.projectiles:[]) {
      const candidates=pairs.get(bullet);if(!candidates||bullet.life<=0)continue;
      const {weapon:bulletWeapon,shooter,bx,by}=interceptors.get(bullet);
      let nearest=null,nearestT=Infinity;
      for(const {missile,t} of candidates) {
        if(!(missile.hp>0)||missile.life<=0||t>=nearestT)continue;
        const hitRadius=TUNING.projectileHitRadius;
        const blocked=world.actorGrid.query(Math.min(bullet.x,bullet.x+bx*t)-hitRadius,Math.min(bullet.y,bullet.y+by*t)-hitRadius,Math.max(bullet.x,bullet.x+bx*t)+hitRadius,Math.max(bullet.y,bullet.y+by*t)+hitRadius).some(a=>{
          if(!world.hittable(a) || !world.enemy(shooter,a))return false;
          const k=clamp(((a.x-bullet.x)*bx+(a.y-bullet.y)*by)/(bx*bx+by*by||1),0,t);
          return Math.hypot(a.x-bullet.x-bx*k,a.y-bullet.y-by*k)<TUNING.projectileHitRadius;
        });
        if(!blocked && t<nearestT &&
          mapRayHit(world.map,bullet.x,bullet.y,bullet.x+Math.cos(bullet.angle)*bullet.speed*dt*t,bullet.y+Math.sin(bullet.angle)*bullet.speed*dt*t)===Infinity){nearest=missile;nearestT=t;}
      }
      if(nearest){
        world.interceptProjectile(nearest,Object.values(bulletWeapon.damageComponents).reduce((a,b)=>a+b,0));
        bullet.life=0;
      }
    }
 }
}
