import {graphicsProfile} from './graphics-quality.js';
import {cloudSilhouette} from './flight-airflow.js';
import {presentationPose as framePose} from './presentation-pose.js';
import {elevationScale} from './elevation-presentation.js';
import {drawActor} from './skeleton.js';
import {isSubmerged} from './water-map.js';
// Bounded reusable whole-unit surfaces: opacity and shadows never expose inner parts.
const composites=new Map(),dryShadowMasks=new Map(),SIZE=192;
let dryShadowBody;
export function clearActorComposites(){
 composites.clear();dryShadowMasks.clear();dryShadowBody=null;
}
const shadowStamps=new WeakMap();
function shadowStamp(data,images,a,time){
 let entries=shadowStamps.get(data);if(!entries){entries=new Map();shadowStamps.set(data,entries);}
 const key=[a.unitId,a.kit,a.slot,a.transformed,a.systemId,a.shield>0].join(':');
 let stamp=entries.get(key);if(stamp)return stamp;
 stamp=surface();const brush=stamp.getContext('2d');brush.imageSmoothingEnabled=false;
 // Bound the transformed sprite rectangles while drawing. Hue rotation and
 // nearest-neighbour sampling keep all opacity inside these rectangles.
 let left=SIZE,top=SIZE,right=0,bottom=0;
 function includeSpriteBounds(ctx,width,height){
  const m=ctx.getTransform();
  const halfW=(Math.abs(m.a)*width+Math.abs(m.c)*height)/2;
  const halfH=(Math.abs(m.b)*width+Math.abs(m.d)*height)/2;
  left=Math.min(left,m.e-halfW);right=Math.max(right,m.e+halfW);
  top=Math.min(top,m.f-halfH);bottom=Math.max(bottom,m.f+halfH);
 }
 drawActor(brush,data,images,{...a,x:SIZE/2,y:SIZE/2,angle:0,elevation:0,heightScaleOverride:1,entryOffsetX:0,entryOffsetY:0,staticPose:true,shadowPass:true},time,1,true,{includeSpriteBounds});
 left=Math.max(0,Math.min(SIZE-1,Math.floor(left)-1));
 top=Math.max(0,Math.min(SIZE-1,Math.floor(top)-1));
 const cropped=document.createElement('canvas');
 cropped.width=Math.max(1,Math.min(SIZE,Math.ceil(right)+1)-left);
 cropped.height=Math.max(1,Math.min(SIZE,Math.ceil(bottom)+1)-top);
 cropped.getContext('2d').drawImage(stamp,-left,-top);
 stamp={image:cropped,x:left-SIZE/2,y:top-SIZE/2};
 if(entries.size>=64)entries.delete(entries.keys().next().value);entries.set(key,stamp);return stamp;
}
function surface(){const c=document.createElement('canvas');c.width=c.height=SIZE;return c;}
export function drawEnvironmentActor(ctx,data,images,a,time,scale,crowded,viewer,shadows){
 const pose=framePose(data,a,time);
 const wet=isSubmerged(data.battleMap,a),cross=wet!==isSubmerged(data.battleMap,viewer)||cloudSilhouette(data.battleMap,a,viewer);
 if(!wet&&!cross&&!shadows){drawActor(ctx,data,images,a,time,scale,crowded,{pose});return;}
 // Ordinary Canvas shadows only retain their mask. The temporary colour surface
 // is consumed synchronously before drawing the next actor.
 const dry=!wet&&!cross,entries=dry?dryShadowMasks:composites,limit=dry?128:64;
 let r=entries.get(a.id);
 if(!r){
  const phase=(entries.size%4)/60;
  if(entries.size>=limit){
   const oldest=entries.keys().next().value;
   r=entries.get(oldest);entries.delete(oldest);r.key=null;
  }else r={body:dry?null:surface(),mask:surface()};
  r.phase=phase;entries.set(a.id,r);
 }
 const body=dry?(dryShadowBody??=surface()):r.body;
 // Keep ordinary units on the original renderer. Water composites retain world-scale detail.
 const visualScale=scale*elevationScale(a);
 const rasterScale=wet||cross?visualScale:1,rasterSize=Math.ceil(SIZE*rasterScale);
 for(const canvas of [body,r.mask])if(canvas.width!==rasterSize){canvas.width=canvas.height=rasterSize;}
 const key=[rasterSize,a.unitId,a.kit,a.slot,a.systemId,a.transformed,a.shield>0,a.psRequested,a.psHp>0,a.en>0,a.opticalCloaked,a.hp>0,wet,cross,a.clip,Math.floor(a.angle*36/Math.PI),a===viewer?time:Math.floor((time+r.phase)*Math.min(crowded?15:30,graphicsProfile().compositeFPS))].join(':');
 if(r.key!==key){r.key=key;
 const b=body.getContext('2d');b.clearRect(0,0,rasterSize,rasterSize);
 drawActor(b,data,images,Object.assign(Object.create(a),{renderPoseOverride:pose,x:rasterSize/2,y:rasterSize/2,elevation:0,heightScaleOverride:1,environmentSubmerged:wet,entryOffsetX:0,entryOffsetY:0}),time,rasterScale,crowded);
 body.renderVersion=(body.renderVersion||0)+1;
 const m=r.mask.getContext('2d');m.clearRect(0,0,rasterSize,rasterSize);m.drawImage(body,0,0);m.globalCompositeOperation='source-in';m.fillStyle='#050b10';m.fillRect(0,0,rasterSize,rasterSize);m.globalCompositeOperation='source-over';r.mask.renderVersion=(r.mask.renderVersion||0)+1;
 }
 const size=SIZE*visualScale;
 const x=a.x+(a.entryOffsetX||0),y=a.y+(a.entryOffsetY||0),height=Math.max(0,a.elevation||0);
 if(shadows&&!cross&&data.battleMap?.environment!=="space"){
 // Greed-style combined silhouette projection, with height-dependent offset and contrast.
 const distance=wet?6:12+height*.45,angle=-Math.PI/4;
 ctx.save();ctx.globalAlpha=(wet?.17:.32)/(1+height*.015);ctx.translate(x+Math.sin(angle)*distance,y-Math.cos(angle)*distance);ctx.scale(wet?1.08:1,wet?.8:.65);ctx.imageSmoothingEnabled=wet;ctx.drawImage(r.mask,-size/2,-size/2,size,size);ctx.restore();
 }
 if(!wet&&!cross){drawActor(ctx,data,images,a,time,scale,crowded,{pose});return;}
 ctx.save();ctx.globalAlpha=cross?.38:wet?.64:1;ctx.imageSmoothingEnabled=false;ctx.drawImage(cross?r.mask:body,x-size/2,y-(a.elevation||0)-size/2,size,size);ctx.restore();
}

// One GPU mask for all visible shadows; no per-unit Canvas rasterization or uploads.
export function drawEnvironmentShadows(ctx,data,images,actors,time,scale,crowded,viewer){
 if(!ctx.beginShadowLayer||data.battleMap?.environment==="space")return false;
 const wet=isSubmerged(data.battleMap,viewer);
 const casters=actors.filter(a=>isSubmerged(data.battleMap,a)===wet&&!cloudSilhouette(data.battleMap,a,viewer));if(!casters.length||!ctx.beginShadowLayer(graphicsProfile().shadowScale))return false;
 for(const a of casters){const h=Math.max(0,a.elevation||0),distance=wet?6:12+h*.45;ctx.save();ctx.translate(a.x+(a.entryOffsetX||0)-Math.SQRT1_2*distance,a.y+(a.entryOffsetY||0)-Math.SQRT1_2*distance);ctx.scale(wet?1.08:1,wet?.8:.65);
 const simple=((ctx.mobile||ctx.crowdShadowLOD)&&actors.length>=24||Number.isFinite(graphicsProfile().shadowDistance))&&a.id!==viewer?.id&&a.id!==viewer?.lock&&!a.entryActive&&a.hp>0&&Math.hypot(a.x-(viewer?.x??a.x),a.y-(viewer?.y??a.y))>(Number.isFinite(graphicsProfile().shadowDistance)?graphicsProfile().shadowDistance:300);
 if(simple){const stamp=shadowStamp(data,images,a,time),factor=scale*elevationScale(a);ctx.rotate(a.angle);ctx.imageSmoothingEnabled=true;ctx.drawImage(stamp.image,stamp.x*factor,stamp.y*factor,stamp.image.width*factor,stamp.image.height*factor);}
 else drawActor(ctx,data,images,a,a.renderTime??time,scale,crowded,{pose:framePose(data,a,a.renderTime??time),x:0,y:0,elevation:0,heightScale:elevationScale(a),entryOffsetX:0,entryOffsetY:0,shadowPass:true});
 ctx.restore();}
 ctx.endShadowLayer(wet?.17:.32);return true;
}
