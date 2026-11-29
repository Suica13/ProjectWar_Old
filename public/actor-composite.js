import {drawActor} from './skeleton.js';
import {isSubmerged} from './water-map.js';
// Bounded reusable whole-unit surfaces: opacity and shadows never expose inner parts.
const cache=new Map(),SIZE=192;
function surface(){const c=document.createElement('canvas');c.width=c.height=SIZE;return c;}
export function drawEnvironmentActor(ctx,data,images,a,time,scale,crowded,viewer,shadows){
 const wet=isSubmerged(data.battleMap,a),cross=wet!==isSubmerged(data.battleMap,viewer);
 if(!wet&&!cross&&!shadows){drawActor(ctx,data,images,a,time,scale,crowded);return;}
 let r=cache.get(a.id);if(!r){r={body:surface(),mask:surface()};cache.set(a.id,r);if(cache.size>64)cache.delete(cache.keys().next().value);}
 // Keep ordinary units on the original renderer. Water composites retain world-scale detail.
 const rasterScale=wet||cross?scale:1,rasterSize=Math.ceil(SIZE*rasterScale);
 for(const canvas of [r.body,r.mask])if(canvas.width!==rasterSize){canvas.width=canvas.height=rasterSize;}
 const b=r.body.getContext('2d');b.clearRect(0,0,rasterSize,rasterSize);
 drawActor(b,data,images,{...a,x:rasterSize/2,y:rasterSize/2,elevation:0,entryOffsetX:0,entryOffsetY:0},time,rasterScale,crowded);
 r.body.renderVersion=(r.body.renderVersion||0)+1;
 const m=r.mask.getContext('2d');m.clearRect(0,0,rasterSize,rasterSize);m.drawImage(r.body,0,0);m.globalCompositeOperation='source-in';m.fillStyle='#050b10';m.fillRect(0,0,rasterSize,rasterSize);m.globalCompositeOperation='source-over';r.mask.renderVersion=(r.mask.renderVersion||0)+1;
 const size=SIZE*scale;
 const x=a.x+(a.entryOffsetX||0),y=a.y+(a.entryOffsetY||0),height=Math.max(0,a.elevation||0);
 if(shadows&&!wet&&!cross){
 // Greed-style combined silhouette projection, with height-dependent offset and contrast.
 const distance=12+height*.45,angle=-Math.PI/4;
 ctx.save();ctx.globalAlpha=.32/(1+height*.015);ctx.translate(x+Math.sin(angle)*distance,y-Math.cos(angle)*distance);ctx.scale(1,.65);ctx.imageSmoothingEnabled=false;ctx.drawImage(r.mask,-size/2,-size/2,size,size);ctx.restore();
 }
 if(!wet&&!cross){drawActor(ctx,data,images,a,time,scale,crowded);return;}
 ctx.save();ctx.globalAlpha=cross?.38:wet?.64:1;ctx.imageSmoothingEnabled=false;ctx.drawImage(cross?r.mask:r.body,x-size/2,y-(a.elevation||0)-size/2,size,size);ctx.restore();
}
