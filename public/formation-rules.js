import {unitData,loadoutCost} from './catalog.js';
import {allowedInFactionBattle,factionRules} from './faction-rules.js';
export const UNIT_COST_OPTIONS=[0,200,250,300,350,400,450,500,550,600,650,700,750,800,900,1000,1250,1500,2000];
export const FORMATION_COST_OPTIONS=[0,500,750,1000,1250,1500,1750,2000,2500,3000,4000,5000,6000];
export const FORMATION_REASONS={unit:'超出单位COST',formation:'超出编组COST',faction:'阵营不合法'};
export function formationEligibility(data,roster,rules,team=0){
 const r=factionRules(rules),entries=roster.map((c,index)=>{
  const cost=c?.unit?loadoutCost(data,c.unit,c.kit):0,reasons=[];
  if(c?.unit){if(r.unitCostLimit&&cost>r.unitCostLimit)reasons.push('unit');if(!allowedInFactionBattle(unitData(data,c.unit).unit,rules,team))reasons.push('faction');}
  return {...c,index,cost,reasons,allowed:!!c?.unit&&!reasons.length};
 });
 const total=entries.reduce((s,c)=>s+c.cost,0),over=!!r.formationCostLimit&&total>r.formationCostLimit;
 if(over)for(const c of entries)if(c.unit)c.reasons.push('formation');
 let activeCost=entries.reduce((s,c)=>s+(c.allowed?c.cost:0),0);
 for(const index of [2,3,1,0]){const c=entries[index];if(!r.formationCostLimit||activeCost<=r.formationCostLimit)break;if(c?.allowed){c.allowed=false;c.budgetDisabled=true;activeCost-=c.cost;}}
 return {entries,total,activeCost,invalid:entries.some(c=>c.reasons.length),available:entries.filter(c=>c.allowed)};
}
