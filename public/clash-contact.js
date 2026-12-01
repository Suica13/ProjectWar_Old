import {unitData} from './catalog.js';
import {actorLocalPose,transform,visible} from './skeleton.js';
import {meleeLayer,meleeGrip,centerGrip} from './melee-blade.js';
import {elevationScale} from './elevation-presentation.js';
import {clashGeometry} from './clash-geometry-data.js';
// Uses the same sprite frame, hand grip, pose and scale as drawActor.
export function clashContact(data,actor,time){
 const model=unitData(data,actor),unit=model.unit,w=model.weapons[actor.clash?.attack.slot??actor.slot],pose=actorLocalPose(model,actor,time);
 const layers=unit.layers.filter(l=>meleeLayer(l,w)&&visible(l,actor,model,time)).sort((a,b)=>(b.bone==='RightWeapon')-(a.bone==='RightWeapon'));
 for(const layer of layers){
  const file=unit.materials.textures[layer.texture];if(!file)continue;
  const path=file.startsWith('@/')?file.slice(2):`units/${unit.id}/${file}`,spec=clashGeometry[path+':'+(layer.frames||1)+':'+(layer.frame||0)];if(!spec)continue;
  const grip=meleeGrip(w,layer,spec.fullEnds||spec.ends);
  const ends=centerGrip(w,layer)?[spec.ends[0],grip]:spec.ends;
  const t=transform(unit,layer,actor.angle,pose),c=Math.cos(t.rotation),s=Math.sin(t.rotation),p=[(ends[0][0]+ends[1][0])/2,(ends[0][1]+ends[1][1])/2];
  if(layer.bone==='RightWeapon'){
   const hand=transform(unit,{bone:'RightArm',offset:{x:0,y:7}},actor.angle,pose),g=grip;
   t.x=hand.x-g[0]*t.scaleX*c+g[1]*t.scaleY*s;t.y=hand.y-g[0]*t.scaleX*s-g[1]*t.scaleY*c;
  }
  const scale=2.6*elevationScale(actor);
  const point=p=>({x:(t.x+p[0]*t.scaleX*c-p[1]*t.scaleY*s)*scale,y:(t.y+p[0]*t.scaleX*s+p[1]*t.scaleY*c)*scale});
  return {...point(p),ends:ends.map(point)};
 }
 const hand=transform(unit,{bone:'RightArm',offset:{x:0,y:7}},actor.angle,pose),scale=2.6*elevationScale(actor);
 return {x:hand.x*scale,y:hand.y*scale};
}
