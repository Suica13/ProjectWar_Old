import {unitData} from './catalog.js';
import {renderRate} from './render-interest.js';
import {actorLocalPose} from './skeleton.js';
// Presentation-only cache shared by body, shadow and trails; never used for hit tests.
const framePoses=new WeakMap();
const peripheralPoses=new Map();
export function presentationPose(data,a,time){
 // Vehicles keep full-rate aiming, but body and shadow share that exact frame pose.
 const fps=unitData(data,a).unit.vehicleController?0:renderRate(a);
 if(fps){const key=[a.unitId,a.kit,a.slot,a.systemId,a.transformed,a.clip,a.clipStart,a.moving,a.boosting,Math.floor(time*fps)].join(':');let hit=peripheralPoses.get(a.id);
  if(!hit||hit.key!==key||hit.data!==data){hit={key,data,pose:a.staticPose?{}:actorLocalPose(data,a,time)};peripheralPoses.set(a.id,hit);if(peripheralPoses.size>128)peripheralPoses.delete(peripheralPoses.keys().next().value);}return hit.pose;
 }
 let hit=framePoses.get(a);if(!hit||hit.time!==time||hit.data!==data){hit={data,time,pose:a.staticPose?{}:actorLocalPose(data,a,time)};framePoses.set(a,hit);}return hit.pose;
}
