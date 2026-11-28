// Visual-only particles: never reuse authoritative projectiles retained by snapshots.
export class ObjectPool {
 constructor(limit=1400){this.limit=limit;this.free=[];}
 acquire(){return this.free.pop()||{};}
 release(item){if(this.free.length<this.limit)this.free.push(item);}
}
export function expireParticles(items,time,enabled,pool){
 let n=0;for(const p of items){if(enabled&&time-p.t<p.life)items[n++]=p;else pool.release(p);}items.length=n;
}
export function trimParticles(items,limit,pool){
 const excess=items.length-limit;if(excess<=0)return;for(let i=0;i<excess;i++)pool.release(items[i]);items.copyWithin(0,excess);items.length=limit;
}
