import {activeMeleeCombo} from './weapon-state.js';
import {presentationPose} from './presentation-pose.js';
import {unitData} from './catalog.js';
import {transform,visible} from './skeleton.js';
import {elevationScale} from './elevation-presentation.js';
import {isSubmerged} from './water-map.js';

import {blade,beamMelee,meleeLayer} from './melee-blade.js';
export {bladePixels} from './melee-blade.js';

export class MeleeTrails{
 constructor(){this.clear();}
 clear(){this.actors=new Map();}
 draw(ctx,root,images,a,time,scale=2.6,viewer=a){
  if(a.hp<=0){this.actors.delete(a.id);return;}
  const data=unitData(root,a),attack=a.attack,w=data.weapons[attack?.slot],wet=isSubmerged(root.battleMap,a),cross=wet!==isSubmerged(root.battleMap,viewer);
  let record=this.actors.get(a.id);const identity=[a.unitId,a.kit,a.slot,a.systemId,a.transformed].join(':');
  if(record&&(record.identity!==identity||time<record.time||time-record.time>.3)){this.actors.delete(a.id);record=null;}
  const combo=attack?activeMeleeCombo(data,a):null,elapsed=time-(attack?.start??a.clipStart);
  const active=!a.stun&&!attack?.skill&&!w?.actionWeapon&&combo&&!w.projectile?.tether&&elapsed>=Math.max(0,(attack.hitStart??combo.hitStart??0)-.05)&&elapsed<=(attack.hitEnd??combo.hitEnd??combo.animationDuration)+.06;
  if(!record&&!active)return;
  if(!record){record={identity,time,tracks:new Map()};this.actors.set(a.id,record);if(this.actors.size>64)this.actors.delete(this.actors.keys().next().value);}
  record.time=time;
  if(active){
   const pose=presentationPose(root,a,time),textures=images.units?.[data.unit.id]||images,size=scale*elevationScale(a);
   for(const layer of data.unit.layers){
    if(!meleeLayer(layer,w)||!visible(layer,a,data,time))continue;
    const image=textures[layer.texture];if(!image)continue;const beam=beamMelee(w),spec=blade(image,layer,beam);if(!spec)continue;
    const t=transform(data.unit,layer,a.angle,pose),c=Math.cos(t.rotation),s=Math.sin(t.rotation);
    const ends=spec.ends.map(([x,y])=>({x:a.x+(a.entryOffsetX||0)+(t.x+x*t.scaleX*c-y*t.scaleY*s)*size,y:a.y+(a.entryOffsetY||0)-(a.elevation||0)+(t.y+x*t.scaleX*s+y*t.scaleY*c)*size}));
    let track=record.tracks.get(layer.name);if(!track){track={color:beam?spec.color:'#b5bdc3',beam,points:[]};record.tracks.set(layer.name,track);}
    const last=track.points.at(-1);if(!last||time-last.t>=1/90){if(last&&Math.hypot(last.ends[0].x-ends[0].x,last.ends[0].y-ends[0].y)>160)track.points=[];track.points.push({t:time,ends});if(track.points.length>12)track.points.shift();}
   }
  }
  ctx.save();ctx.globalCompositeOperation='source-over';
  for(const [key,track]of record.tracks){
   track.points=track.points.filter(p=>time-p.t<.16);if(!track.points.length){record.tracks.delete(key);continue;}
   ctx.fillStyle=cross?'#050b10':track.color;
   for(let i=1;i<track.points.length;i++){
    const p=track.points[i-1],q=track.points[i];ctx.globalAlpha=(track.beam?.3:.16)*Math.max(0,1-(time-p.t)/.16)*(cross?.38:wet?.64:1);
    if(track.beam&&!cross){const gradient=ctx.createLinearGradient(p.ends[0].x,p.ends[0].y,p.ends[1].x,p.ends[1].y);gradient.addColorStop(0,'transparent');gradient.addColorStop(.5,track.color);gradient.addColorStop(1,track.color);ctx.fillStyle=gradient;}
    ctx.beginPath();ctx.moveTo(p.ends[0].x,p.ends[0].y);ctx.lineTo(p.ends[1].x,p.ends[1].y);ctx.lineTo(q.ends[1].x,q.ends[1].y);ctx.lineTo(q.ends[0].x,q.ends[0].y);ctx.closePath();ctx.fill();
    if(track.beam&&!cross){
     // Narrow luminous rim over a fading translucent ribbon. No canvas blur or particles.
     const fade=Math.max(0,1-(time-p.t)/.16)*(wet?.64:1);
     ctx.globalCompositeOperation='lighter';ctx.lineCap='round';
     for(const [width,alpha,color]of [[4,.13,track.color],[1.2,.48,'#fff5ee']]){
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.globalAlpha=fade*alpha;
      ctx.beginPath();ctx.moveTo(p.ends[1].x,p.ends[1].y);ctx.lineTo(q.ends[1].x,q.ends[1].y);ctx.stroke();
     }
     ctx.globalCompositeOperation='source-over';
    }
   }
  }
  ctx.restore();if(!record.tracks.size)this.actors.delete(a.id);
 }
}
