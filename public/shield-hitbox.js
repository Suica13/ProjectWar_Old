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
 const p=[ox*c+oy*s,-ox*s+oy*c],d=[dx*c+dy*s,-dx*s+dy*c],h=[b.halfWidth,b.halfHeight];let lo=0,hi=1;
 for(let i=0;i<2;i++){if(Math.abs(d[i])<1e-9){if(Math.abs(p[i])>h[i])return Infinity;}else{let a=(-h[i]-p[i])/d[i],z=(h[i]-p[i])/d[i];if(a>z)[a,z]=[z,a];lo=Math.max(lo,a);hi=Math.min(hi,z);if(lo>hi)return Infinity;}}
 return lo;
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
