import {isSubmerged} from './water-map.js';
import { unitData } from "./catalog.js";
import { TUNING } from "./simulation.js";
// Bake the blur once; per-segment Canvas shadows stall dense projectile scenes.
const trailSprites=new WeakMap();
function bakedTrail(image,trail){
 let variants=trailSprites.get(image);if(!variants){variants=new Map();trailSprites.set(image,variants);}
 const key=[trail.width,trail.glow,trail.color].join(':');if(variants.has(key))return variants.get(key);
 const pad=Math.ceil(trail.glow*1.2)+2,canvas=document.createElement('canvas');canvas.width=Math.ceil(trail.width+pad*2);canvas.height=64+pad*2;
 const ctx=canvas.getContext('2d');ctx.shadowColor=trail.color+'66';ctx.shadowBlur=trail.glow*.4;ctx.drawImage(image,(canvas.width-trail.width)/2,pad,trail.width,64);
 variants.set(key,canvas);return canvas;
}
export class TrailRing {
 constructor(capacity=64){this.capacity=capacity;this.slots=new Array(capacity);this.head=0;this.length=0;}
 at(index){if(index<0)index+=this.length;if(index<0||index>=this.length)return undefined;return this.slots[(this.head+index)%this.capacity];}
 push(x,y,t,submerged){let index;if(this.length<this.capacity){index=(this.head+this.length++)%this.capacity;}else{index=this.head;this.head=(this.head+1)%this.capacity;}const p=this.slots[index]??(this.slots[index]={});p.x=x;p.y=y;p.t=t;p.submerged=submerged;return p;}
 shift(){if(this.length){this.head=(this.head+1)%this.capacity;this.length--;}}
 clear(){this.head=0;this.length=0;}
}
// World-space history preserves curved missile paths and survives projectile removal.
export class ProjectileTrails {
  records = new Map();
  freeRecords = [];
  lastTime = -Infinity;
  constructor(data, images) {
    Object.assign(this, { data, images });
  }
  clear() {
    for(const record of this.records.values()){record.points.clear();if(this.freeRecords.length<256)this.freeRecords.push(record);}
    this.records.clear();
    this.lastTime = -Infinity;
  }
  update(projectiles, time, elapsed = 0) {
    if (time < this.lastTime - 0.5) this.clear();
    time = Math.max(time, this.lastTime);
    this.lastTime = time;
    for (const p of projectiles) {
      if(p.artillery)continue;
      const config = unitData(this.data, p).weapons[p.slot]?.projectile;
      if (!config?.trail) continue;
      const distance = Math.min(typeof p.id==="string"?0:elapsed,p.life)*p.speed+(config.forwardOffset||0)*TUNING.scale;
      const x=p.x+Math.cos(p.angle)*distance,y=p.y+Math.sin(p.angle)*distance-(p.elevation||0),submerged=isSubmerged(this.data.battleMap,p);
      let record=this.records.get(p.id);
      if(!record){const age=Math.max(0,Math.min(.02,time-(p.t??time)));record=this.freeRecords.pop()||{points:new TrailRing()};record.trail=config.trail;record.points.clear();record.points.push(x-Math.cos(p.angle)*p.speed*age,y-Math.sin(p.angle)*p.speed*age,time-age,submerged);this.records.set(p.id,record);}
      const last=record.points.at(-1);
      if(time-last.t>=1/60-1e-6&&Math.hypot(x-last.x,y-last.y)>.1)record.points.push(x,y,time,submerged);
    }
    for (const [id, record] of this.records) {
      const cutoff = time - record.trail.lifetime;
      while (record.points.length > 1 && record.points.at(1).t < cutoff)
        record.points.shift();
      if(record.points.at(-1).t<cutoff){this.records.delete(id);record.points.clear();if(this.freeRecords.length<256)this.freeRecords.push(record);}
    }
  }
  draw(ctx, projectiles, time, elapsed = 0, crowded = false) {
    this.update(projectiles, time, elapsed);
    for (const { trail, points } of this.records.values()) {
      const image = this.images[trail.texture];
      if (!image) continue;
      const stride = Math.max(1,Math.ceil((points.length-1)/8));
      for (let i = 0; i < points.length-1; i += stride) {
        const a = points.at(i),
          b = points.at(Math.min(points.length-1,i+stride)),
          age = Math.max(0, time - (a.t + b.t) / 2);
        const fade = Math.max(0, 1 - age / trail.lifetime);
        if (!fade) continue;
        const length = Math.hypot(b.x - a.x, b.y - a.y);
        ctx.save();
        ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
        ctx.rotate(Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2);
        ctx.globalAlpha *= (trail.opaque ? 1 : trail.alpha * fade)*(a.submerged?.64:1);
        ctx.imageSmoothingEnabled = true;
        if (trail.glow) {
          ctx.globalCompositeOperation = "lighter";

        }
        const width =
          trail.width * (trail.kind === "smoke" ? 1 + 0.25 * fade : 1);
        if(trail.glow){const sprite=bakedTrail(image,trail),h=(length+2)*sprite.height/64;ctx.drawImage(sprite,-sprite.width/2,-h/2,sprite.width,h);}
        else ctx.drawImage(image, -width / 2, -length / 2 - 1, width, length + 2);
        ctx.restore();
      }
    }
  }
}
