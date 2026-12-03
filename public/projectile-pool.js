// Pool simulation-owned records only. Public snapshots copy them; synchronous render
// and serializer callers may explicitly borrow records until the next simulation step.
export class ProjectilePool {
 constructor(limit=4096){this.limit=limit;this.free=[];this.owned=new WeakSet();this.leased=new WeakSet();this.created=0;this.reused=0;}
 acquire(){let p=this.free.pop();if(p){this.reused++;for(const key in p)p[key]=undefined;}else{p={};this.owned.add(p);this.created++;}this.leased.add(p);return p;}
 release(p){if(!this.owned.has(p)||!this.leased.delete(p))return;if(this.free.length<this.limit)this.free.push(p);}
}
export function compactProjectiles(items,pool,keep){let n=0;for(let i=0;i<items.length;i++){const p=items[i];if(keep(p))items[n++]=p;else pool.release(p);}items.length=n;return items;}
export function copyProjectile(p){const copy={};for(const key in p){const v=p[key];if(v!==undefined)copy[key]=v&&typeof v==='object'?{...v}:v;}return copy;}
