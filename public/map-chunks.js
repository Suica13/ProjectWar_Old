import {paintPvpTerrain,waterFrames} from './pvp-terrain.js';
﻿// Bounded full-resolution terrain cache; the returned canvas is a small overview.
export function createChunkedMap(map,images,{chunkSize=1000,maxChunks=32,overviewSize=2048}={}){
 const overview=document.createElement('canvas'),ratio=Math.min(1,overviewSize/Math.max(map.width,map.height));
 overview.width=Math.ceil(map.width*ratio);overview.height=Math.ceil(map.height*ratio);
 Object.assign(overview,{chunked:true,worldWidth:map.width,worldHeight:map.height,chunkSize,maxChunks,chunks:new Map(),spriteImages:images,destroyedIds:new Set(),destroyedKey:'',tilesets:[...map.tilesets].reverse()});
 overview.baked=!!map.terrainChunks?.length;
 const ctx=overview.getContext('2d');ctx.scale(overview.width/map.width,overview.height/map.height);paintRegion(ctx,map,overview,{x:0,y:0,w:map.width,h:map.height},true);
 return overview;
}
function paintRegion(ctx,map,cache,r,overview=false){
 ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();ctx.imageSmoothingEnabled=false;ctx.fillStyle='#36383b';ctx.fillRect(r.x,r.y,r.w,r.h);
 const x0=Math.max(0,Math.floor(r.x/map.tileWidth)),x1=Math.min(map.columns-1,Math.floor((r.x+r.w)/map.tileWidth)),y0=Math.max(0,Math.floor(r.y/map.tileHeight)),y1=Math.min(Math.ceil(map.layers[0].tiles.length/map.columns)-1,Math.floor((r.y+r.h)/map.tileHeight));
 if(map.proceduralTheme)paintPvpTerrain(ctx,map,r);
 else if(cache.baked){for(const t of map.terrainChunks){if(t.x>r.x+r.w||t.y>r.y+r.h||t.x+t.width<r.x||t.y+t.height<r.y)continue;const im=cache.spriteImages[t.file],p=t.padding||0;im.terrainTexture=true;im.bakedTerrain=p>0;ctx.drawImage(im,p,p,im.width-p*2,im.height-p*2,t.x,t.y,t.width+.05,t.height+.05);}}
 else for(const layer of map.layers)for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const raw=layer.tiles[y*map.columns+x]>>>0,gid=raw&0x1fffffff;if(!gid)continue;
  const ts=cache.tilesets.find(t=>t.firstgid<=gid),n=gid-ts.firstgid;
  ctx.save();ctx.translate((x+.5)*map.tileWidth,(y+.5)*map.tileHeight);
  if(raw&0x20000000)ctx.transform(0,1,1,0,0,0);ctx.scale(raw&0x80000000?-1:1,raw&0x40000000?-1:1);
  ctx.drawImage(cache.spriteImages[ts.file],n%ts.columns*ts.tileWidth,Math.floor(n/ts.columns)*ts.tileHeight,ts.tileWidth,ts.tileHeight,-map.tileWidth/2,-map.tileHeight/2,map.tileWidth,map.tileHeight);ctx.restore();
 }
 for(const s of map.sprites){const dead=cache.destroyedIds.has(s.buildingId);if((s.canopy&&!overview)||(dead&&!s.destroyedFile)||!overlap(s,r))continue;ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.angle);paintSprite(ctx,cache.spriteImages[dead?s.destroyedFile:s.file],s);ctx.restore();}
 for(const o of map.obstacles)if(cache.destroyedIds.has(o.id)&&!map.sprites.some(s=>s.buildingId===o.id&&s.destroyedFile)&&overlap(o,r))paintRubble(ctx,o);
 ctx.restore();
}
function radius(o){return Math.ceil(Math.hypot(o.width*Math.max(o.pivotX??.5,1-(o.pivotX??.5)),o.height*Math.max(o.pivotY??.5,1-(o.pivotY??.5))))+32;}
function overlap(o,r){const d=radius(o);return o.x+d>=r.x&&o.x-d<=r.x+r.w&&o.y+d>=r.y&&o.y-d<=r.y+r.h;}
export function drawChunkedMap(ctx,map,cache,buildings,bounds){
 const destroyed=buildings.filter(b=>b.hp<=0).map(b=>b.id),key=destroyed.join(',');
 if(cache.destroyedKey!==key){
  const next=new Set(destroyed),changed=new Set([...next,...cache.destroyedIds].filter(id=>next.has(id)!==cache.destroyedIds.has(id))),regions=[];
  for(const o of [...map.sprites,...map.obstacles])if(changed.has(o.buildingId||o.id)){const d=radius(o);regions.push({x:o.x-d,y:o.y-d,w:d*2,h:d*2});}
  cache.destroyedIds=next;cache.destroyedKey=key;cache.renderVersion=(cache.renderVersion||0)+1;
  for(const [id,chunk]of cache.chunks)if(regions.some(r=>r.x<chunk.x+chunk.canvas.width&&r.x+r.w>chunk.x&&r.y<chunk.y+chunk.canvas.height&&r.y+r.h>chunk.y)){chunk.canvas.width=chunk.canvas.height=1;cache.chunks.delete(id);}
  const overview=cache.getContext('2d');for(const r of regions)paintRegion(overview,map,cache,r,true);
 }
 if(!bounds){ctx.drawImage(cache,0,0,map.width,map.height);return;}
 if(cache.baked){drawBakedRegion(ctx,map,cache,bounds);return;}
 const size=cache.chunkSize,x0=Math.max(0,Math.floor(bounds.x/size)),y0=Math.max(0,Math.floor(bounds.y/size)),x1=Math.min(Math.ceil(map.width/size)-1,Math.floor((bounds.x+bounds.width)/size)),y1=Math.min(Math.ceil(map.height/size)-1,Math.floor((bounds.y+bounds.height)/size));
 // Extreme debug zoom uses the overview instead of thrashing the bounded cache.
 if((x1-x0+1)*(y1-y0+1)>cache.maxChunks){ctx.drawImage(cache,0,0,map.width,map.height);return;}
 for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
  const id=x+','+y;let chunk=cache.chunks.get(id);
  if(chunk){cache.chunks.delete(id);cache.chunks.set(id,chunk);}else{
   let recycled;
   if(cache.chunks.size>=cache.maxChunks){const oldest=cache.chunks.keys().next().value,old=cache.chunks.get(oldest);recycled=old.canvas;cache.chunks.delete(oldest);}
   const canvas=recycled||document.createElement('canvas'),width=Math.min(size,map.width-x*size)+4,height=Math.min(size,map.height-y*size)+4;if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
   canvas.terrainTexture=true;chunk={canvas,x:x*size-2,y:y*size-2};chunk.water=waterFrames(map,{x:chunk.x,y:chunk.y,w:width,h:height});const paint=canvas.getContext('2d');paint.setTransform(1,0,0,1,0,0);paint.translate(-chunk.x,-chunk.y);paintRegion(paint,map,cache,{x:chunk.x,y:chunk.y,w:canvas.width,h:canvas.height});canvas.renderVersion=(canvas.renderVersion||0)+1;cache.chunks.set(id,chunk);
  }
  const smoothing=ctx.imageSmoothingEnabled;ctx.imageSmoothingEnabled=false;ctx.drawImage(chunk.canvas,chunk.x,chunk.y);if(chunk.water)ctx.drawImage(chunk.water[Math.floor(performance.now()/350)%3],chunk.x,chunk.y,chunk.canvas.width,chunk.canvas.height);ctx.imageSmoothingEnabled=smoothing;
 }
}

function drawBakedRegion(ctx,map,cache,b){
 ctx.save();ctx.imageSmoothingEnabled=false;
 for(const t of map.terrainChunks){if(t.x>b.x+b.width||t.y>b.y+b.height||t.x+t.width<b.x||t.y+t.height<b.y)continue;const im=cache.spriteImages[t.file],p=t.padding||0;im.terrainTexture=true;im.bakedTerrain=p>0;ctx.drawImage(im,p,p,im.width-p*2,im.height-p*2,t.x,t.y,t.width+.05,t.height+.05);}
 const r={x:b.x,y:b.y,w:b.width,h:b.height};
 for(const s of map.sprites){const dead=cache.destroyedIds.has(s.buildingId);if(s.canopy||(dead&&!s.destroyedFile)||!overlap(s,r))continue;ctx.save();ctx.translate(s.x,s.y);ctx.rotate(s.angle);paintSprite(ctx,cache.spriteImages[dead?s.destroyedFile:s.file],s);ctx.restore();}
 for(const o of map.obstacles)if(cache.destroyedIds.has(o.id)&&!map.sprites.some(s=>s.buildingId===o.id&&s.destroyedFile)&&overlap(o,r))paintRubble(ctx,o);
 ctx.restore();
}

// Sparse, deterministic debris leaves the original pavement visible between fragments.
function paintRubble(ctx,o){
 ctx.save();ctx.translate(o.x,o.y);ctx.rotate(o.angle||0);
 if(o.material==='tree'){ctx.fillStyle='#665744';ctx.fillRect(-o.width*.3,-8,o.width*.6,16);ctx.restore();return;}
 for(let i=0;i<24;i++){
  const a=i*2.39996323,r=Math.sqrt((i+.5)/24),x=Math.cos(a)*r*o.width*.44,y=Math.sin(a)*r*o.height*.44;
  const size=Math.min(o.width,o.height)*(.025+(i%4)*.008);
  ctx.fillStyle=['#55534b','#777267','#898377','#464640'][i%4];
  ctx.beginPath();ctx.moveTo(x-size,y);ctx.lineTo(x-size*.3,y-size*.65);ctx.lineTo(x+size*.8,y-size*.3);ctx.lineTo(x+size,y+size*.5);ctx.lineTo(x-size*.4,y+size*.6);ctx.closePath();ctx.fill();
 }
 ctx.restore();
}

function paintSprite(ctx,image,s){const x=-s.width*s.pivotX,y=-s.height*s.pivotY;if(s.atlasCell==null){ctx.drawImage(image,x,y,s.width,s.height);return;}const w=image.width/4,h=image.height/4;ctx.drawImage(image,(s.atlasCell%4)*w,Math.floor(s.atlasCell/4)*h,w,h,x,y,s.width,s.height);}

export function drawTreeCanopies(ctx,map,cache,bounds){
 if(!cache?.chunked)return;
 // A separate bounded cache also works when terrain comes from pre-baked images.
 cache.canopySprites??=map.sprites.filter(s=>s.canopy);
 if(!cache.canopySprites.length)return;
 cache.canopyChunks??=new Map();
 if(cache.canopyVersion!==cache.renderVersion){cache.canopyChunks.clear();cache.canopyVersion=cache.renderVersion;}
 const size=cache.chunkSize,x0=Math.max(0,Math.floor(bounds.x/size)),y0=Math.max(0,Math.floor(bounds.y/size)),x1=Math.min(Math.ceil(map.width/size)-1,Math.floor((bounds.x+bounds.width)/size)),y1=Math.min(Math.ceil(map.height/size)-1,Math.floor((bounds.y+bounds.height)/size));
 for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){
 const key=cx+','+cy,x=cx*size,y=cy*size,w=Math.min(size,map.width-x),h=Math.min(size,map.height-y);
 let chunk=cache.canopyChunks.get(key);
 if(chunk){cache.canopyChunks.delete(key);cache.canopyChunks.set(key,chunk);}else{
 const sprites=cache.canopySprites.filter(s=>!cache.destroyedIds.has(s.buildingId)&&overlap(s,{x,y,w,h}));
 chunk={};
 if(sprites.length){
 const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.imageSmoothingEnabled=false;g.translate(-x,-y);
 for(const s of sprites){g.save();g.translate(s.x,s.y);g.rotate(s.angle);paintSprite(g,cache.spriteImages[s.file],s);g.restore();}
 c.terrainTexture=true;chunk.canvas=c;
 }
 if(cache.canopyChunks.size>=cache.maxChunks){const oldest=cache.canopyChunks.keys().next().value,old=cache.canopyChunks.get(oldest);if(old.canvas)old.canvas.width=old.canvas.height=1;cache.canopyChunks.delete(oldest);}
 cache.canopyChunks.set(key,chunk);
 }
 if(chunk.canvas)ctx.drawImage(chunk.canvas,x,y);
 }
}

export const aboveTreeCanopy=a=>!!a.flying||(a.elevation||0)>5;
