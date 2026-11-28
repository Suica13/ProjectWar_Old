import {unitData,kitSlot} from './catalog.js';
export function previewActor(root,profile,unitId=profile.unit,selectedKit){
 const base=unitData(root,unitId),kit=selectedKit??(profile.unit===unitId?profile.kit:profile.loadouts?.[unitId])??base.unit.weaponKits[0].id;
 const model=unitData(root,{unitId,kit});
 return {x:0,y:0,angle:Math.PI/2,unitId,kit,staticPose:true,slot:kitSlot(model,kit),shield:model.unit.shield.hp,hp:model.unit.stats.hp,clip:'Common_Idle',clipStart:0,walkStart:0,preview:true};
}
