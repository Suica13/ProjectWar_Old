import {recoverStun} from './status-effects.js';
import {resolveMapCollision,mapRayContact} from './battle-map.js';
export const COMBAT_SKILLS=[
 {"id": "hover_movement", "type": "passive", "name": "\u6c14\u57ab\u673a\u80fd", "icon": "units/MS_09/textures/HoverMove_1.png", "description": "\u4f7f\u7528\u6c14\u57ab\u79fb\u52a8\u52a8\u753b\u4e0e\u5730\u9762\u7279\u6548\uff0c\u63a8\u8fdb\u79fb\u52a8\u65f6\u589e\u52a0\u60ef\u6027\u3002"},
 {id:'assault_armor',type:'passive',name:'\u7a81\u51fb\u88c5\u7532',icon:'ui/abilities/AssaultArmor.png',description:'\u63a8\u8fdb\u5668\u79fb\u52a8\u65f6\uff0c\u6700\u7ec8 DP \u4f24\u5bb3\u51cf\u5c11 25%\u3002'},
 {id:'forced_injection',type:'passive',name:'\u5f3a\u5236\u55b7\u5c04',icon:'ui/abilities/ForcedBoost.png',description:'\u8d77\u6b65\u63a8\u8fdb\u901f\u5ea6\u989d\u5916\u63d0\u9ad8 10%\u3002'},
 {id:'emergency_evasion',type:'passive',name:'\u7d27\u6025\u56de\u907f',icon:'ui/abilities/EmergencyEvasionController.png',description:'0.3 \u79d2\u5185\u53cc\u51fb\u63a8\u8fdb\u952e\uff0c\u8017\u5c3d\u63a8\u8fdb\u5668\uff0c\u89e3\u9664\u786c\u76f4\u5e76\u6e05\u7a7a DP\uff0c\u6cbf\u8f93\u5165\u65b9\u5411\u56de\u907f\u3002'},
 {id:'melee_combo_control',type:'passive',name:'\u683c\u6597\u8fde\u51fb\u63a7\u5236',icon:'ui/abilities/CqbPostureControl.png',description:'\u683c\u6597\u52a8\u4f5c\u4e2d\uff0c\u6700\u7ec8 DP \u4f24\u5bb3\u51cf\u5c11 25%\u3002'}
];
export const hasCombatSkill=(unit,id)=>unit.abilities?.some(s=>s.id===id)===true;
export function skillDpMultiplier(unit,actor,weapons){let value=1;if(actor.boosting&&actor.moving&&hasCombatSkill(unit,'assault_armor'))value*=.75;if(actor.attack&&!actor.attack.skill&&weapons[actor.attack.slot]?.type==='melee'&&hasCombatSkill(unit,'melee_combo_control'))value*=.75;return value;}
// Incoming travel direction points into the target; matching facing means a rear hit.
export function rearCritical(target,owner,weapon,angle,shield){return !weapon.areaDamage&&!shield&&!!owner&&owner.id!==target.id&&weapon.trueDamage==null&&weapon.type!=='status'&&Number.isFinite(angle)&&Math.cos(angle-target.angle)>1e-6?1.25:1;}
export function canEvade(unit,a,time){return hasCombatSkill(unit,'emergency_evasion')&&a.hp>0&&!a.entryActive&&!a.clash&&!a.overheated&&(unit.boostCapacity||0)>0&&a.heat<(unit.boostCapacity||0)&&!(a.evasionUntil>time);}
export function startEvasion(world,a,data,direction,serial=(a.evasionSerial||0)+1){
 if(!canEvade(data.unit,a,world.time))return false;
 const length=Math.hypot(direction.x,direction.y),angle=length>.01?Math.atan2(direction.y,direction.x):a.angle;
 recoverStun(world,a,data,true);a.evasionSerial=serial;a.evasionStartedAt=world.time;a.evasionUntil=world.time+.35;a.evasionAngle=angle;
 a.heat=data.unit.boostCapacity;a.overheated=true;a.boosting=true;a.moving=true;a.attack=null;a.counterStance=null;a.artillery=null;a.reload=a.secondaryReload=0;a.primaryRemaining=a.secondaryRemaining=0;a.secondaryPending=a.firePressPending=a.meleeBuffered=false;a.charging=a.secondaryCharging=false;a.guarding=false;a.switchUntil=0;
 world.clip(a,'Common_Guard_A_L');a.clipOnce=false;
 world.event('emergencyEvasion',{actor:a.id,unitId:a.unitId,x:a.x,y:a.y,elevation:a.elevation,angle,serial});return true;
}
export function advanceEvasion(world,a,data,dt){
 if(a.stun){a.evasionUntil=0;return false;}
 if(!(a.evasionUntil>world.time-dt))return false;
 const step=Math.min(dt,Math.max(0,a.evasionUntil-(world.time-dt))),speed=600,ox=a.x,oy=a.y;
 const x=ox+Math.cos(a.evasionAngle)*speed*step,y=oy+Math.sin(a.evasionAngle)*speed*step;
 const hit=mapRayContact(world.map,ox,oy,x,y,true,32),t=hit.obstacle?Math.max(0,hit.t-.001):1;
 a.x=Math.max(50,Math.min(world.width-50,ox+(x-ox)*t));a.y=Math.max(50,Math.min(world.height-50,oy+(y-oy)*t));resolveMapCollision(world.map,a,32);
 a.vx=a.moveVX=(a.x-ox)/dt;a.vy=a.moveVY=(a.y-oy)/dt;a.walkSpeed=Math.hypot(a.vx,a.vy);a.boosting=a.moving=true;
 if(world.time>=a.evasionUntil){a.boosting=false;a.boostHeld=!!a.input.boost;}
 return true;
}
