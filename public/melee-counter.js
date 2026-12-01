import {unitData,mainSlots,weaponSlotNumber} from './catalog.js';
export function counterStance(data,a){return !!a.counterStance&&a.counterStance.slot===a.slot&&data.weapons[a.slot]?.counter?.active&&data.weapons[a.slot]?.counter?.enabled&&a.hp>0&&!a.stun&&!a.switchUntil&&!a.attack;}
export function tryMeleeCounter(world,a,target){
 const data=unitData(world.data,a),w=data.weapons[a.slot],c=w?.counter;
 if(!counterStance(data,a)||!target||target.hp<=0||!world.enemy(a,target)||world.time<(target.spawnProtectedUntil||0))return false;
 const stage=c.stage;if(!stage||!data.animations[stage.clip])return false;
 a.counterRevision=(a.counterRevision||0)+1;
 world.freezeMotion(target);target.attack=null;target.meleeBuffered=false;target.counterStance=null;target.stun='down';target.stunUntil=world.time+Math.max(c.stunSeconds,stage.hitEnd+.15);target.guarding=false;target.reload=target.secondaryReload=0;target.switchUntil=0;world.clip(target,'Common_Stagger');target.clipOnce=true;
 a.clip=stage.clip;a.clipStart=world.time;a.clipOnce=true;a.animationEnd=world.time+stage.animationDuration;a.comboIndex=0;a.cooldown=stage.animationDuration;a.weaponReady[a.slot]=a.animationEnd;a.angle=Math.atan2(target.y-a.y,target.x-a.x);
 a.attack={slot:a.slot,counter:true,counterTarget:target.id,comboIndex:0,emitted:false,angle:a.angle,hitAt:world.time+stage.hitStart,endAt:a.animationEnd,duration:stage.animationDuration,hitStart:stage.hitStart,hitEnd:stage.hitEnd,lungeEnd:0,lungeDistance:0,hitIds:[]};
 world.event('stun',{actor:target.id,unitId:target.unitId,x:target.x,y:target.y,effect:'Stagger_1'});return true;
}

// Resolve the equipped primary melee once for both finisher damage channels.
function finisherSource(data,a){
 const slot=mainSlots(data,a.kit).find(s=>weaponSlotNumber(data,a.kit,s)===1),primary=data.weapons[slot],current=data.weapons[a.attack.slot];
 return primary?.type==='melee'&&!primary.actionWeapon?primary:current;
}
export function finisherDamageComponents(data,a){
 const source=finisherSource(data,a),multiplier=a.attack.clashFinish?1.5:1;
 return Object.fromEntries(Object.entries(source.damageComponents).map(([kind,value])=>[kind,value*multiplier]));
}
export function clashFinisherDP(data,a){
 const source=finisherSource(data,a);
 return (source.nativePayload?.DpDamage??source.combos?.[0]?.dpDamage??0)*2;
}
