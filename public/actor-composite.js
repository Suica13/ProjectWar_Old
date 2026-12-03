import {graphicsProfile} from './graphics-quality.js';
import {cloudSilhouette} from './flight-airflow.js';
import {presentationPose as framePose} from './presentation-pose.js';
import {elevationScale} from './elevation-presentation.js';
import {drawActor} from './skeleton.js';
import {isSubmerged} from './water-map.js';
// Bounded reusable whole-unit surfaces: opacity and shadows never expose inner parts.
const cache=new Map(),SIZE=192;
const shadowStamps=new WeakMap();
function shadowStamp(data,images,a,time){
 let entries=shadowStamps.get(data);if(!entries){entries=new Map();shadowStamps.set(data,entries);}
 const key=[a.unitId,a.kit,a.slot,a.transformed,a.systemId,a.shield>0].join(':');
 let stamp=entries.get(key);if(stamp)return stamp;
 stamp=surface();const brush=stamp.getContext('2d');brush.imageSmoothingEnabled=false;
 drawActor(brush,data,images,{...a,x:SIZE/2,y:SIZE/2,angle:0,elevation:0,heightScaleOverride:1,entryOffsetX:0,entryOffsetY:0,staticPose:true,shadowPass:true},time,1,true);
 if(entries.size>=64)entries.delete(entries.keys().next().value);entries.set(key,stamp);return stamp;
}
function surface(){const c=document.createElement('canvas');c.width=c.height=SIZE;return c;}
export function drawEnvironmentActor(ctx,data,images,a,time,scale,crowded,viewer,shadows){
 const pose=framePose(data,a,time);
 const wet=isSubmerged(data.battleMap,a),cross=wet!==isSubmerged(data.battleMap,viewer)||cloudSilhouette(data.battleMap,a,viewer);
 if(!wet&&!cross&&!shadows){drawActor(ctx,data,images,a,time,scale,crowded,{pose});return;}
 let r=cache.get(a.id);if(!r){r={body:surface(),mask:surface(),phase:(cache.size%4)/60};cache.set(a.id,r);if(cache.size>64)cache.delete(cache.keys().next().value);}
 // Keep ordinary units on the original renderer. Water composites retain world-scale detail.
 const visualScale=scale*elevationScale(a);
 const rasterScale=wet||cross?visualScale:1,rasterSize=Math.ceil(SIZE*rasterScale);
 for(const canvas of [r.body,r.mask])if(canvas.width!==rasterSize){canvas.width=canvas.height=rasterSize;}
 const key=[rasterSize,a.unitId,a.kit,a.slot,a.systemId,a.transformed,a.shield>0,a.psRequested,a.psHp>0,a.en>0,a.opticalCloaked,a.hp>0,wet,cross,a.clip,Math.floor(a.angle*36/Math.PI),a===viewer?time:Math.floor((time+r.phase)*Math.min(crowded?15:30,graphicsProfile().compositeFPS))].join(':');
 if(r.key!==key){r.key=key;
 const b=r.body.getContext('2d');b.clearRect(0,0,rasterSize,rasterSize);
 drawActor(b,data,images,Object.assign(Object.create(a),{renderPoseOverride:pose,x:rasterSize/2,y:rasterSize/2,elevation:0,heightScaleOverride:1,environmentSubmerged:wet,entryOffsetX:0,entryOffsetY:0}),time,rasterScale,crowded);
 r.body.renderVersion=(r.body.renderVersion||0)+1;
 const m=r.mask.getContext('2d');m.clearRect(0,0,rasterSize,rasterSize);m.drawImage(r.body,0,0);m.globalCompositeOperation='source-in';m.fillStyle='#050b10';m.fillRect(0,0,rasterSize,rasterSize);m.globalCompositeOperation='source-over';r.mask.renderVersion=(r.mask.renderVersion||0)+1;
 }
 const size=SIZE*visualScale;
 const x=a.x+(a.entryOffsetX||0),y=a.y+(a.entryOffsetY||0),height=Math.max(0,a.elevation||0);
 if(shadows&&!cross&&data.battleMap?.environment!=="space"){
 // Greed-style combined silhouette projection, with height-dependent offset and contrast.
 const distance=wet?6:12+height*.45,angle=-Math.PI/4;
 ctx.save();ctx.globalAlpha=(wet?.17:.32)/(1+height*.015);ctx.translate(x+Math.sin(angle)*distance,y-Math.cos(angle)*distance);ctx.scale(wet?1.08:1,wet?.8:.65);ctx.imageSmoothingEnabled=wet;ctx.drawImage(r.mask,-size/2,-size/2,size,size);ctx.restore();
 }
 if(!wet&&!cross){drawActor(ctx,data,images,a,time,scale,crowded,{pose});return;}
 ctx.save();ctx.globalAlpha=cross?.38:wet?.64:1;ctx.imageSmoothingEnabled=false;ctx.drawImage(cross?r.mask:r.body,x-size/2,y-(a.elevation||0)-size/2,size,size);ctx.restore();
}

// One GPU mask for all visible shadows; no per-unit Canvas rasterization or uploads.
export function drawEnvironmentShadows(ctx,data,images,actors,time,scale,crowded,viewer){
 if(!ctx.beginShadowLayer||data.battleMap?.environment==="space")return false;
 const wet=isSubmerged(data.battleMap,viewer);
 const casters=actors.filter(a=>isSubmerged(data.battleMap,a)===wet&&!cloudSilhouette(data.battleMap,a,viewer));if(!casters.length||!ctx.beginShadowLayer())return false;
 for(const a of casters){const h=Math.max(0,a.elevation||0),distance=wet?6:12+h*.45;ctx.save();ctx.translate(a.x+(a.entryOffsetX||0)-Math.SQRT1_2*distance,a.y+(a.entryOffsetY||0)-Math.SQRT1_2*distance);ctx.scale(wet?1.08:1,wet?.8:.65);
 const simple=((ctx.mobile||ctx.crowdShadowLOD)&&actors.length>=24||Number.isFinite(graphicsProfile().shadowDistance))&&a.id!==viewer?.id&&a.id!==viewer?.lock&&!a.entryActive&&a.hp>0&&Math.hypot(a.x-(viewer?.x??a.x),a.y-(viewer?.y??a.y))>(Number.isFinite(graphicsProfile().shadowDistance)?graphicsProfile().shadowDistance:300);
 if(simple){const stamp=shadowStamp(data,images,a,time),size=SIZE*scale*elevationScale(a);ctx.rotate(a.angle);ctx.imageSmoothingEnabled=true;ctx.drawImage(stamp,-size/2,-size/2,size,size);}
 else drawActor(ctx,data,images,a,a.renderTime??time,scale,crowded,{pose:framePose(data,a,a.renderTime??time),x:0,y:0,elevation:0,heightScale:elevationScale(a),entryOffsetX:0,entryOffsetY:0,shadowPass:true});
 ctx.restore();}
 ctx.endShadowLayer(wet?.17:.32);return true;
}
