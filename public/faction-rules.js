export const FACTION_GROUPS={order:['EFSF','OMNI'],rebellion:['ZEON','ZAFT']};
export const FACTION_NAMES={EFSF:'地球联邦军',OMNI:'地球联合军',ZEON:'吉翁公国军',ZAFT:'扎夫特',ORB:'奥布',PMC:'民间军事公司'};
export const SUBMODES={order:'守序 vs 反抗',UC0079:'UC0079',CE0071:'CE0071'};
export const ENABLED_SUBMODES=['order','UC0079'];
export function factionRules(value={}){return {submode:ENABLED_SUBMODES.includes(value?.submode)?value.submode:'order',factionRestriction:value?.factionRestriction!==false,unitCostLimit:Math.max(0,Math.min(100000,Math.floor(Number(value?.unitCostLimit)||0))),formationCostLimit:Math.max(0,Math.min(400000,Math.floor(Number(value?.formationCostLimit)||0)))};}
export function factionMatches(unit,filter){return !filter||(FACTION_GROUPS[filter]||[filter]).some(t=>unit.tags?.includes(t));}
export function teamFaction(rules,team){const mode=factionRules(rules).submode;return mode==='UC0079'?(team===0?'EFSF':'ZEON'):mode==='CE0071'?(team===0?'OMNI':'ZAFT'):(team===0?'order':'rebellion');}
export function teamFactionName(rules,team){const key=teamFaction(rules,team);return {order:'守序',rebellion:'反抗',...FACTION_NAMES}[key];}
export function allowedInFactionBattle(unit,rules,team){
 if(!rules)return true;const r=factionRules(rules);
 if(r.submode==='UC0079'&&!unit.tags?.some(t=>/^(?:UC_)?0079(?:T|_T)/.test(t)))return false;
 if(r.submode==='CE0071'&&!unit.tags?.some(t=>/^CE_?0071(?:T|_T)/.test(t)))return false;
 return !r.factionRestriction||factionMatches(unit,teamFaction(r,team));
}
