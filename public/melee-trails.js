import {activeMeleeCombo} from './weapon-state.js';
import {presentationPose} from './presentation-pose.js';
import {unitData} from './catalog.js';
import {transform,visible} from './skeleton.js';
import {elevationScale} from './elevation-presentation.js';
import {isSubmerged} from './water-map.js';

import {blade,beamMelee,meleeLayer,centerGrip} from './melee-blade.js';
export {bladePixels} from './melee-blade.js';

const BEAM_TRAIL_LIFETIME=.28;
const BEAM_TRAIL_SAMPLES=24;

// One continuous curved ribbon per pass: no independently shaded frame wedges.
function curvedEdge(ctx,points){
 for(let i=1;i<points.length-1;i++)ctx.quadraticCurveTo(points[i].x,points[i].y,(points[i].x+points[i+1].x)/2,(points[i].y+points[i+1].y)/2);
 const last=points.at(-1);ctx.lineTo(last.x,last.y);
}
export function drawBeamRibbon(ctx,points,color,time,opacity=1){
 if(points.length<3)return;
 const first=points[0],last=points.at(-1),age=Math.max(0,1-(time-last.t)/.10);
 const center=p=>({x:(p.ends[0].x+p.ends[1].x)/2,y:(p.ends[0].y+p.ends[1].y)/2});
 const from=center(first),to=center(last);
 if(Math.hypot(to.x-from.x,to.y-from.y)<1)return;
 const axis={x:last.ends[1].x-last.ends[0].x,y:last.ends[1].y-last.ends[0].y},length=Math.hypot(axis.x,axis.y);
 const travel=Math.hypot(to.x-from.x,to.y-from.y);
 const thrust=length>0&&Math.abs((to.x-from.x)*axis.x+(to.y-from.y)*axis.y)/(travel*length)>.85;
 ctx.save();ctx.globalCompositeOperation='lighter';
 // Spread the luminous core across the swept blade, not just its tip.
 // Broad low-opacity layers keep the ribbon airy and soften both edges.
 const layers=[];
 // Fine low-opacity edge bands replace the visibly stepped, opaque outer rim.
 for(let i=0;i<10;i++){const u=i/9;layers.push([-.24+u*.28,1.14-u*.28,.008+.036*Math.sin(u*Math.PI/2),color,.25+u*.13]);}
 layers.push([.08,.82,.025,'#ffffff',.62],[.14,.76,.025,'#ffffff',.68],[.20,.70,.025,'#ffffff',.74]);
 for(const [inner,outer,alpha,tint,fadeStart]of layers){
  const gradient=ctx.createLinearGradient(from.x,from.y,to.x,to.y);
  gradient.addColorStop(0,'transparent');gradient.addColorStop(fadeStart,'transparent');gradient.addColorStop(1,tint);ctx.fillStyle=gradient;
  const left=[],right=[];
  for(let i=0;i<points.length;i++){
   const p=points[i],u=(p.t-first.t)/Math.max(.001,last.t-first.t);
   const taper=.4+.6*Math.sin(Math.min(1,u)*Math.PI/2),mid=(inner+outer)/2,half=(outer-inner)*taper/2;
   const dx=p.ends[1].x-p.ends[0].x,dy=p.ends[1].y-p.ends[0].y;
   // A thrust sweeps almost zero area. Give its axial streak a soft finite width.
   const spread=thrust?.045*taper*(outer-inner):0,nx=-dy*spread,ny=dx*spread;
   left.push({x:p.ends[0].x+dx*(mid-half)+nx,y:p.ends[0].y+dy*(mid-half)+ny});
   right.push({x:p.ends[0].x+dx*(mid+half)-nx,y:p.ends[0].y+dy*(mid+half)-ny});
  }
  ctx.globalAlpha=alpha*opacity*age;if(ctx.fillRibbon){ctx.fillRibbon(left,right);continue;}ctx.beginPath();ctx.moveTo(left[0].x,left[0].y);curvedEdge(ctx,left);
  ctx.lineTo(right.at(-1).x,right.at(-1).y);curvedEdge(ctx,right.reverse());ctx.closePath();ctx.fill();
 }
 ctx.restore();
}

export function beamSegments(ends,doubleEnded=false,extend=true){
 const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 const segments=doubleEnded?[[ends[0],mix(ends[0],ends[1],.45)],[ends[1],mix(ends[0],ends[1],.55)]]:[ends];
 return segments.map(([tip,grip])=>[extend?mix(grip,tip,1.1*.95):tip,grip]);
}

export class MeleeTrails{
 constructor(){this.clear();}
 clear(){this.actors=new Map();}
 draw(ctx,root,images,a,time,scale=2.6,viewer=a){
  // Once the attack ends, Idle blending must neither emit nor replay a stored ribbon.
  if(a.hp<=0||!a.attack||a.stun){this.actors.delete(a.id);return;}
  const data=unitData(root,a),attack=a.attack,w=data.weapons[attack?.slot],wet=isSubmerged(root.battleMap,a),cross=wet!==isSubmerged(root.battleMap,viewer);
  let record=this.actors.get(a.id);const identity=[a.unitId,a.kit,a.slot,a.systemId,a.transformed].join(':');
  if(record&&(record.identity!==identity||time<record.time||time-record.time>.3)){this.actors.delete(a.id);record=null;}
  const combo=attack?activeMeleeCombo(data,a):null,elapsed=time-(attack?.start??a.clipStart);
  // Damage windows can end well before a double-saber finishing sweep.
  // Follow the full visual attack, but clear immediately when Idle blending begins.
  const beam=beamMelee(w),start=beam?0:Math.max(0,(attack?.hitStart??combo?.hitStart??0)-.05),end=beam?(attack?.duration??combo?.animationDuration):((attack?.hitEnd??combo?.hitEnd??combo?.animationDuration)+.06);
  const active=!a.stun&&!attack?.skill&&!w?.actionWeapon&&combo&&!w.projectile?.tether&&elapsed>=start&&elapsed<=end;
  if(!record&&!active)return;
  if(!record){record={identity,time,tracks:new Map()};this.actors.set(a.id,record);if(this.actors.size>64)this.actors.delete(this.actors.keys().next().value);}
  record.time=time;
  if(active){
   const pose=presentationPose(root,a,time),textures=images.units?.[data.unit.id]||images,size=scale*elevationScale(a);
   for(const layer of data.unit.layers){
    if(!meleeLayer(layer,w)||!visible(layer,a,data,time))continue;
    const image=textures[layer.texture];if(!image)continue;const beam=beamMelee(w),spec=blade(image,layer,beam);if(!spec)continue;
    const t=transform(data.unit,layer,a.angle,pose),c=Math.cos(t.rotation),s=Math.sin(t.rotation);
    const segments=beamSegments(spec.ends,beam&&centerGrip(w,layer),beam);
    for(const [index,segment]of segments.entries()){
    const ends=segment.map(([x,y])=>({x:a.x+(a.entryOffsetX||0)+(t.x+x*t.scaleX*c-y*t.scaleY*s)*size,y:a.y+(a.entryOffsetY||0)-(a.elevation||0)+(t.y+x*t.scaleX*s+y*t.scaleY*c)*size}));
    let track=record.tracks.get(layer.name+':'+index);if(!track){track={color:beam?spec.color:'#b5bdc3',beam,points:[]};record.tracks.set(layer.name+':'+index,track);}
    const stroke=attack.start+':'+attack.comboIndex;if(track.stroke!==stroke){track.points=[];track.stroke=stroke;}
    const last=track.points.at(-1);if(!last||time-last.t>=1/90){if(last&&Math.hypot(last.ends[0].x-ends[0].x,last.ends[0].y-ends[0].y)>160)track.points=[];track.points.push({t:time,ends});if(track.points.length>(beam?BEAM_TRAIL_SAMPLES:12))track.points.shift();}
    }
   }
  }
  ctx.save();ctx.globalCompositeOperation='source-over';
  for(const [key,track]of record.tracks){
   track.points=track.points.filter(p=>time-p.t<(track.beam?BEAM_TRAIL_LIFETIME:.16));if(!track.points.length){record.tracks.delete(key);continue;}
   if(track.beam&&!cross){drawBeamRibbon(ctx,track.points,track.color,time,wet?.64:1);continue;}
   ctx.fillStyle=cross?'#050b10':track.color;
   for(let i=1;i<track.points.length;i++){
    const p=track.points[i-1],q=track.points[i];ctx.globalAlpha=.16*Math.max(0,1-(time-p.t)/.16)*(cross?.38:wet?.64:1);
    ctx.beginPath();ctx.moveTo(p.ends[0].x,p.ends[0].y);ctx.lineTo(p.ends[1].x,p.ends[1].y);ctx.lineTo(q.ends[1].x,q.ends[1].y);ctx.lineTo(q.ends[0].x,q.ends[0].y);ctx.closePath();ctx.fill();
   }
  }
  ctx.restore();if(!record.tracks.size)this.actors.delete(a.id);
 }
}
