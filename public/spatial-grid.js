// Conservative broad phase. Exact collision tests remain in their original callers.
const cellKey=(x,y)=>x>=-32768&&x<32768&&y>=-32768&&y<32768?(x+32768)*65536+y+32768:x+','+y;
export class SpatialGrid {
 constructor(size=512,uniquePoints=false){this.uniquePoints=uniquePoints;this.size=size;this.cells=new Map();this.pool=[];this.seen=new Set();}
 clear(){for(const bucket of this.cells.values()){bucket.length=0;this.pool.push(bucket);}this.cells.clear();}
 insert(item,minX=item.x,minY=item.y,maxX=minX,maxY=minY){const s=this.size;for(let y=Math.floor(minY/s);y<=Math.floor(maxY/s);y++)for(let x=Math.floor(minX/s);x<=Math.floor(maxX/s);x++){const key=cellKey(x,y);let b=this.cells.get(key);if(!b){b=this.pool.pop()||[];this.cells.set(key,b);}b.push(item);}}
 query(minX,minY,maxX,maxY,out=[]){out.length=0;this.seen.clear();const s=this.size;for(let y=Math.floor(minY/s);y<=Math.floor(maxY/s);y++)for(let x=Math.floor(minX/s);x<=Math.floor(maxX/s);x++){const b=this.cells.get(cellKey(x,y));if(!b)continue;for(const item of b)if(this.uniquePoints||!this.seen.has(item)){if(!this.uniquePoints)this.seen.add(item);out.push(item);}}return out;}
}
const maps=new WeakMap();
export function mapCandidates(map,minX,minY,maxX,maxY,ordered=true){
 return readMapCandidates(map,minX,minY,maxX,maxY,ordered).slice();
}
// Internal collision callers only iterate this list. Its elements retain
// current obstacle health while cached windows share the same ordering.
export function readMapCandidates(map,minX,minY,maxX,maxY,ordered=true){
 if(!map)return [];
 let index=maps.get(map);
 if(!index||index.source!==map.obstacles||index.count!==map.obstacles.length){
  const grid=new SpatialGrid(512),order=new Map();
  for(let i=0;i<map.obstacles.length;i++){
   const obstacle=map.obstacles[i],c=Math.abs(Math.cos(obstacle.angle)),s=Math.abs(Math.sin(obstacle.angle));
   const x=(obstacle.width*c+obstacle.height*s)/2,y=(obstacle.width*s+obstacle.height*c)/2;
   grid.insert(obstacle,obstacle.x-x,obstacle.y-y,obstacle.x+x,obstacle.y+y);
   order.set(obstacle,i);
  }
  index={grid,order,source:map.obstacles,count:map.obstacles.length,windows:new Map()};
  maps.set(map,index);
 }
 const size=index.grid.size,left=Math.floor(minX/size),top=Math.floor(minY/size);
 const nx=Math.floor(maxX/size)-left,ny=Math.floor(maxY/size)-top;
 // The broad phase returns whole buckets. Moving within the same cells changes
 // exact intersections but does not change these candidate references or their order.
 const local=(nx===0||nx===1)&&(ny===0||ny===1);
 const key=local?cellKey(left,top):null,slot=(ordered?4:0)+2*ny+nx;
 let windows=local?index.windows.get(key):null;
 if(windows?.[slot])return windows[slot];
 const result=index.grid.query(minX,minY,maxX,maxY);
 if(ordered)result.sort((a,b)=>index.order.get(a)-index.order.get(b));
 if(local){
  if(!windows){
   if(index.windows.size>=256)index.windows.delete(index.windows.keys().next().value);
   windows=[];index.windows.set(key,windows);
  }
  windows[slot]=result;
 }
 return result;
}
export function invalidateMapIndex(map){maps.delete(map);}
export class MinHeap {
 constructor(){this.values=[];}
 get length(){return this.values.length;}
 push(id,score){const a=this.values,item={id,score};let i=a.length;a.push(item);while(i>0){const p=(i-1)>>1;if(a[p].score<=score)break;a[i]=a[p];i=p;}a[i]=item;}
 pop(){const a=this.values,first=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1].score<a[c].score)c++;if(a[c].score>=last.score)break;a[i]=a[c];i=c;}a[i]=last;}return first.id;}
}
