import {transform,visible} from './skeleton.js';
import {presentationPose} from './presentation-pose.js';
import {meleeLayer} from './melee-blade.js';
import {elevationScale} from './elevation-presentation.js';
export function meleeEffectAnchor(data,actor,event,id,time,scale=2.6){
 const w=data.weapons[event.slot],pose=presentationPose(data,actor,time),size=scale*elevationScale(actor);
 const layers=data.unit.layers.filter(l=>meleeLayer(l,w)&&visible(l,actor,data,time));
 const side=/_L(?:_|$)/.test(id)?'Left':'Right',layer=layers.find(l=>l.bone.startsWith(side))||layers[0];
 const bone=w?.effectBone?{bone:w.effectBone,offset:{x:0,y:0},rotation:0,scale:1}:layer||{bone:side+'Arm',offset:{x:0,y:0},rotation:0,scale:1};
 const t=transform(data.unit,bone,actor.angle,pose);
 return {x:actor.x+(actor.entryOffsetX||0)+t.x*size,y:actor.y+(actor.entryOffsetY||0)-(actor.elevation||0)+t.y*size,rotation:t.rotation,scale:size};
}

// Linear kick streaks point along travel; saber arcs rotate with the weapon.
export function meleeEffectPlacement(data,actor,event,id,time,effect,scale=2.6){
 const w=data.weapons[event.slot],point=meleeEffectAnchor(data,actor,event,id,time,scale);
 return {...point,angle:w.swingAnchor==='foot'?actor.angle:point.rotation-Math.PI/2-(effect.rotation+90)*Math.PI/180,scale:point.scale*(w.effectScale??1),anchored:true};
}
