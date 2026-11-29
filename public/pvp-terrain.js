// Pixel-scale textures and terrain painted only into bounded cached chunks.
const textures=new Map();
function pattern(ctx,name){let c=textures.get(name);if(!c){c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),palette=name==='water'?['#263f48','#2b4650','#35515a','#425d63']:name==='soil'?['#68675a','#737061','#5c5e51','#7b7666']:['#4b5340','#505944','#555d46','#454f3d'];g.fillStyle=palette[0];g.fillRect(0,0,64,64);let seed=93;for(let i=0;i<420;i++){seed=Math.imul(seed,1664525)+1013904223>>>0;const x=seed%64,y=(seed>>>8)%64;g.fillStyle=palette[(seed>>>16)%4];g.fillRect(x,y,name==='water'?3:2,1);}const low=document.createElement('canvas');low.width=low.height=32;low.getContext('2d').drawImage(c,0,0,32,32);c=low;textures.set(name,c);}return ctx.createPattern(c,'repeat');}
export function paintPvpTerrain(ctx,map,r){
 if(map.proceduralTheme==='orbital'){
 ctx.fillStyle='#0b111b';ctx.fillRect(r.x,r.y,r.w,r.h);const step=192;
 for(let y=Math.floor(r.y/step);y<=(r.y+r.h)/step;y++)for(let x=Math.floor(r.x/step);x<=(r.x+r.w)/step;x++){let n=(Math.imul(x+1,73856093)^Math.imul(y+1,19349663))>>>0;ctx.fillStyle=['#56616d','#333e4c','#8b949b'][n%3];ctx.fillRect(x*step+n%160,y*step+(n>>>8)%160,n%5===0?3:2,2);}
 }else{
 ctx.fillStyle=pattern(ctx,'grass');ctx.fillRect(r.x,r.y,r.w,r.h);
 // Deterministic broad soil, moss and gravel patches: baked once, no per-frame work.
 for(let y=0;y<map.height;y+=320)for(let x=0;x<map.width;x+=320){
 if(x+500<r.x||y+500<r.y||x-180>r.x+r.w||y-180>r.y+r.h)continue;
 const n=(Math.imul(x+31,73856093)^Math.imul(y+71,19349663))>>>0;
 ctx.globalAlpha=.28;ctx.fillStyle=['#505540','#545643','#464e3c','#5b5b49'][n%4];
 ctx.beginPath();ctx.ellipse(x+n%160,y+(n>>>8)%160,80+n%160,55+(n>>>12)%90,(n%10)*.3,0,Math.PI*2);ctx.fill();
 for(let i=0;i<9;i++){ctx.fillStyle=i%2?'#666957':'#414a39';ctx.fillRect(x+(n+i*71)%320,y+((n>>>7)+i*43)%320,8+i%3*4,4+i%4);}
 }
 ctx.globalAlpha=1;
 // Broad winding dirt tracks connect the six bases through three combat lanes.
 ctx.lineCap='round';ctx.strokeStyle=pattern(ctx,'soil');ctx.lineWidth=360;
 for(const y of [2400,6400,10400]){ctx.beginPath();ctx.moveTo(700,y);ctx.bezierCurveTo(2400,y-240,4200,y,5600,y);ctx.lineTo(13600,y);ctx.bezierCurveTo(15000,y,16800,y+240,18500,y);ctx.stroke();}
 ctx.lineWidth=280;for(const x of [1500,9600,17700]){ctx.beginPath();ctx.moveTo(x,1100);ctx.lineTo(x,x===9600?8500:11600);ctx.stroke();}
 const river=map.river;for(const [width,color]of [[river.width+110,'#747461'],[river.width+50,'#485344'],[river.width,'#2b424a']]){ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();river.points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.stroke();}
 for(const b of map.dryRegions){ctx.fillStyle='#6c6e65';ctx.fillRect(b.x,b.y,b.width,b.height);ctx.fillStyle='#424c4a';ctx.fillRect(b.x,b.y+24,b.width,b.height-48);ctx.strokeStyle='#9a9981';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(b.x,b.y+18);ctx.lineTo(b.x+b.width,b.y+18);ctx.moveTo(b.x,b.y+b.height-18);ctx.lineTo(b.x+b.width,b.y+b.height-18);ctx.stroke();ctx.fillStyle='#797c70';for(let x=b.x+24;x<b.x+b.width;x+=120){ctx.fillRect(x,b.y,16,32);ctx.fillRect(x,b.y+b.height-32,16,32);}}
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
