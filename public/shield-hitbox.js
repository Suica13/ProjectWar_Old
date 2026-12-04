import {actorLocalPose,transform,visible} from './skeleton.js';
// Physical arm-mounted plate; dimensions are world units, independent of camera zoom.
export function shieldBoxes(data,actor,time){
 if(!(actor.shield>0))return [];
 const layers=data.unit.layers.filter(l=>l.visibleWhen?.shieldVisible&&visible(l,actor,data,time));
 if(!layers.length)return [];
 const pose=actor.staticPose?{}:actorLocalPose(data,actor,time);
 return layers.map(l=>{const t=transform(data.unit,l,actor.angle,pose),size=l.shieldHitbox||{};return {x:actor.x+t.x*2.6,y:actor.y+t.y*2.6,angle:t.rotation,halfWidth:(size.width??14)*Math.abs(t.scaleX)/2,halfHeight:(size.length??62)*Math.abs(t.scaleY)/2};});
}
export function segmentBox(x,y,ex,ey,b){
 const c=Math.cos(b.angle),s=Math.sin(b.angle),ox=x-b.x,oy=y-b.y,dx=ex-x,dy=ey-y;
 const px=ox*c+oy*s,py=-ox*s+oy*c,vx=dx*c+dy*s,vy=-dx*s+dy*c;
 let lo=0,hi=1;
 if(Math.abs(vx)<1e-9){if(Math.abs(px)>b.halfWidth)return Infinity;}
 else{
  const t0=(-b.halfWidth-px)/vx,t1=(b.halfWidth-px)/vx;
  lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));
  if(lo>hi)return Infinity;
 }
 if(Math.abs(vy)<1e-9){if(Math.abs(py)>b.halfHeight)return Infinity;}
 else{
  const t0=(-b.halfHeight-py)/vy,t1=(b.halfHeight-py)/vy;
  lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));
 }
 return lo<=hi?lo:Infinity;
}
export function shieldRay(boxes,x,y,ex,ey){let t=Infinity;for(const b of boxes)t=Math.min(t,segmentBox(x,y,ex,ey,b));return t;}
export function bodyRay(x,y,ex,ey,b,r){const dx=ex-x,dy=ey-y,ox=x-b.x,oy=y-b.y,a=dx*dx+dy*dy,c=ox*ox+oy*oy-r*r;if(c<=0)return 0;if(!a)return Infinity;const q=ox*dx+oy*dy,disc=q*q-a*c;if(disc<0)return Infinity;const t=(-q-Math.sqrt(disc))/a;return t>=0&&t<=1?t:Infinity;}

// Draw exactly the collision-space boxes, without visual elevation/scale offsets.
export function drawShieldBoxes(ctx,data,actor,time){
 if(actor.hp<=0)return;
 for(const b of shieldBoxes(data,actor,time)){
  ctx.save();ctx.translate(b.x,b.y);ctx.rotate(b.angle);ctx.strokeStyle='#66ff99';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-b.halfWidth,-b.halfHeight);ctx.lineTo(b.halfWidth,-b.halfHeight);ctx.lineTo(b.halfWidth,b.halfHeight);ctx.lineTo(-b.halfWidth,b.halfHeight);ctx.closePath();ctx.stroke();ctx.restore();
 }
}
