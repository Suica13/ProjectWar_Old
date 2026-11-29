import {mapBases} from './deployment-points.js';
export function prepareHeadquarters(map){
 if(!map||map.headquartersReady)return map;
 map.headquartersReady=true;map.obstacles??=[];map.sprites??=[];
 for(const b of mapBases(map)){
 const id='hq-'+b.id,size=540;
 // The HQ occupies the base centre; deployed units may leave its rooftop.
 const x=b.x,y=b.y;
 map.obstacles.push({id,x,y,width:378,height:378,angle:0,hp:1e12,headquarters:true,owner:b.owner});
 map.sprites=map.sprites.filter(s=>!(s.atlasCell===15&&s.x===b.x&&s.y===b.y));
 map.sprites.push({file:'maps/pvp/hq.png',x,y,width:size,height:size,pivotX:.5,pivotY:.5,angle:0,buildingId:id});
 }
 return map;
}
export function buildingAcceptsWeapon(b,w,team){
 if(b.headquarters)return b.owner!==team;
 if(b.material==='tree')return w.type!=='melee'&&!w.skill&&!(w.nativePayload?.ProjectileExplosionRange>0)&&!(w.nativePayload?.ProjectileBlastRange>0);
 return true;
}
