// Conservative broad phase. Exact collision tests remain in their original callers.
const cellKey=(x,y)=>x>=-32768&&x<32768&&y>=-32768&&y<32768?(x+32768)*65536+y+32768:x+','+y;
export class SpatialGrid {
 constructor(size=512,uniquePoints=false){this.uniquePoints=uniquePoints;this.size=size;this.cells=new Map();this.pool=[];this.seen=new Set();}
 clear(){for(const bucket of this.cells.values()){bucket.length=0;this.pool.push(bucket);}this.cells.clear();}
 insert(item,minX=item.x,minY=item.y,maxX=minX,maxY=minY){const s=this.size;for(let y=Math.floor(minY/s);y<=Math.floor(maxY/s);y++)for(let x=Math.floor(minX/s);x<=Math.floor(maxX/s);x++){const key=cellKey(x,y);let b=this.cells.get(key);if(!b){b=this.pool.pop()||[];this.cells.set(key,b);}b.push(item);}}
 query(minX,minY,maxX,maxY,out=[]){out.length=0;this.seen.clear();const s=this.size;for(let y=Math.floor(minY/s);y<=Math.floor(maxY/s);y++)for(let x=Math.floor(minX/s);x<=Math.floor(maxX/s);x++){const b=this.cells.get(cellKey(x,y));if(!b)continue;for(const item of b)if(this.uniquePoints||!this.seen.has(item)){if(!this.uniquePoints)this.seen.add(item);out.push(item);}}return out;}
}
const maps=new WeakMap();
export function mapCandidates(map,minX,minY,maxX,maxY,ordered=true){if(!map)return [];let cached=maps.get(map);if(!cached||cached.source!==map.obstacles||cached.count!==map.obstacles.length){const grid=new SpatialGrid(512),order=new Map();for(const[o,i]of map.obstacles.map((o,i)=>[o,i])){const c=Math.abs(Math.cos(o.angle)),s=Math.abs(Math.sin(o.angle)),x=(o.width*c+o.height*s)/2,y=(o.width*s+o.height*c)/2;grid.insert(o,o.x-x,o.y-y,o.x+x,o.y+y);order.set(o,i);}cached={grid,source:map.obstacles,count:map.obstacles.length,order};maps.set(map,cached);}const result=cached.grid.query(minX,minY,maxX,maxY);return ordered?result.sort((a,b)=>cached.order.get(a)-cached.order.get(b)):result;}
export function invalidateMapIndex(map){maps.delete(map);}
export class MinHeap {
 constructor(){this.values=[];}
 get length(){return this.values.length;}
 push(id,score){const a=this.values,item={id,score};let i=a.length;a.push(item);while(i>0){const p=(i-1)>>1;if(a[p].score<=score)break;a[i]=a[p];i=p;}a[i]=item;}
 pop(){const a=this.values,first=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1].score<a[c].score)c++;if(a[c].score>=last.score)break;a[i]=a[c];i=c;}a[i]=last;}return first.id;}
}
