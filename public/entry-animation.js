export const LANDING_SETTLE = 1.4;
export const ENTRY_STYLES = {slide:{name:"\u6ed1\u884c\u7a7a\u964d",duration:2/1.5,height:90,redeployHeight:60,distance:240}};
export function entryPose(actor,elapsed,style="slide"){
 const config=ENTRY_STYLES[style]||ENTRY_STYLES.slide,t=elapsed>=config.duration-1e-9?1:Math.max(0,elapsed/config.duration),remaining=(1-t)**2;
 return {entryStyle:style,entryActive:t<1,elevation:1+((actor.entryHeight??config.height)-1)*(1-t)*(1-.25*t),entryOffsetX:-Math.cos(actor.angle)*config.distance*remaining||0,entryOffsetY:-Math.sin(actor.angle)*config.distance*remaining||0,boosting:elapsed>=0&&t<1,moving:elapsed>=0&&t<1,moveAngle:actor.angle+(elapsed>=config.duration*.75&&t<1?Math.PI:0),boostAge:Math.max(0,elapsed)};
}

// Visual-only sampling: deployment authority and input gates remain unchanged.
export function presentEntry(actor,time){
 const start=actor.entryAnimationStart;
 if(actor.hp<=0||actor.stun||!Number.isFinite(start))return actor;
 const duration=(ENTRY_STYLES[actor.entryStyle]||ENTRY_STYLES.slide).duration;
 if(!actor.entryActive)return actor;
 const pose=entryPose(actor,time-start,actor.entryStyle);
 return {...actor,...pose,entryLandedAt:time>=start+duration?start+duration:actor.entryLandedAt,renderTime:time};
}
