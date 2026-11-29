// Pixel-scale textures and terrain painted only into bounded cached chunks.
export function paintPvpTerrain(ctx,map,r){
 if(map.proceduralTheme==='orbital'){
 ctx.fillStyle='#080e19';ctx.fillRect(r.x,r.y,r.w,r.h);
 let seed=8123;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const count=Math.round(1400*map.width*map.height/(6400*4200));
 for(let i=0;i<count;i++){const x=rnd()*map.width,y=rnd()*map.height,size=rnd()*2+1;if(x+size*2<r.x||y+size*2<r.y||x>r.x+r.w||y>r.y+r.h)continue;ctx.fillStyle=i%9?'#526274':'#9daeb9';ctx.fillRect(x,y,size*2,size*2);}

 }
}

// Three reusable low-resolution wave frames per visible river chunk; bounded by terrain LRU.
export function waterFrames(map,r){
 if(!map.river)return null;
 const pts=map.river.points,reach=map.river.width/2+2;
 if(!pts.some((p,i)=>i&&Math.max(p.x,pts[i-1].x)+reach>=r.x&&Math.min(p.x,pts[i-1].x)-reach<=r.x+r.w&&Math.max(p.y,pts[i-1].y)+reach>=r.y&&Math.min(p.y,pts[i-1].y)-reach<=r.y+r.h))return null;
 return [0,1,2].map(frame=>{
 const c=document.createElement('canvas');c.width=Math.ceil(r.w/4);c.height=Math.ceil(r.h/4);const g=c.getContext('2d');
 g.scale(.25,.25);g.translate(-r.x,-r.y);g.strokeStyle='#2b424a';g.lineWidth=map.river.width;g.lineCap='round';g.lineJoin='round';g.beginPath();pts.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.stroke();
 g.globalCompositeOperation='source-atop';g.strokeStyle='#354c53';g.lineWidth=3;
 for(let y=Math.floor(r.y/64)*64;y<r.y+r.h;y+=64)for(let x=Math.floor(r.x/96)*96;x<r.x+r.w;x+=96){const n=(x*17+y*31)>>>0;g.beginPath();g.moveTo(x+frame*8,y+n%29);g.quadraticCurveTo(x+24+frame*8,y+n%29-5,x+44+frame*8,y+n%29);g.stroke();}
 g.globalCompositeOperation='destination-out';for(const b of map.dryRegions)g.fillRect(b.x-2,b.y-2,b.width+4,b.height+4);return c;
 });
}
