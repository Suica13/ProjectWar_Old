import {reducedTurnSpeed} from './equipment-penalties.js';
const walk=u=>(u.mobility?.moveSpeed??u.sourceStats?.walkSpeed??0)*(u.mobility?.worldScale??240);
const boost=u=>Math.max(0,(u.mobility?.boostSpeed??u.sourceStats?.boostSpeed??0)*(u.mobility?.worldScale??240)+(u.equipmentBoostSpeedPenalty||0));
const defenses=(u,field)=>['shell','beam','melee','dp'].reduce((sum,k)=>sum+(u.defenses?.[k]?.[field]||0),0);
const parts=[
 [[u=>u.stats?.hp||0,.8],[u=>u.shield?.hp||0,.2]],
 [[walk,.65],[u=>reducedTurnSpeed(u,u.mobility?.moveRotateSpeed??110),.35]],
 [[u=>100+(u.attackBonuses?.shooting||0),.35],[u=>100+(u.attackBonuses?.beam||0),.075],[u=>100+(u.attackBonuses?.shell||0),.075],[u=>100+(u.attackBonuses?.melee||0),.5]],
 [[u=>u.stats?.en||0,1]],
 [[u=>defenses(u,'percent'),.7],[u=>defenses(u,'flat'),.3]],
 [[boost,.4],[u=>u.boostCapacity??100,.4],[u=>u.duel?.boostRecoverSpeed??25,.2]],
];
// Stable reference: the baseline Gundam scores 100/3, independently of roster size.
export function unitRadarRatings(unit,gundam){
 return parts.map(axis=>{const active=axis.filter(([get])=>get(gundam)>0),weight=active.reduce((s,[,w])=>s+w,0);return weight?Math.round(Math.min(100,Math.max(0,100*active.reduce((s,[get,w])=>s+w*Math.max(0,get(unit))/(3*get(gundam)),0)/weight))):0;});
}
