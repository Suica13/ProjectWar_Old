
export const DAMAGE_TYPES={shell:'实弹伤害',beam:'光束伤害',melee:'格斗伤害',meleeShell:'格斗实弹伤害',meleeBeam:'格斗光束伤害',shellAP:'实弹穿甲伤害',beamAP:'光束穿甲伤害',meleeAP:'格斗穿甲伤害'};
const normalizeParts=parts=>{const result={...parts};if(Object.hasOwn(result,'explosion')){result.shell=(result.shell||0)+result.explosion;delete result.explosion;}return result;};
export const hasAreaDamage=w=>!!(w.nativePayload?.ProjectileExplosionRange||w.nativePayload?.ProjectileBlastRange||w.explosionDamage!=null||w.mortar);
const total=parts=>Object.values(parts||{}).reduce((a,b)=>a+b,0);
export function damageGroup(w,kind='direct'){
 const saved=w.damageProfile?.[kind];if(saved)return {...structuredClone(saved),components:normalizeParts(saved.components)};
 if(kind==='area')return {components:normalizeParts(w.explosionDamageComponents??(w.explosionDamage==null?w.damageComponents:{[w.type==='beam'?'beam':'shell']:w.explosionDamage})),dp:w.explosionDp??w.nativePayload?.DpDamage??0};
 if(kind==='charged')return {components:{beam:w.fullCharge?.damage??w.damagePerShot*1.5},dp:(w.nativePayload?.DpDamage||0)*1.5};
 return {components:normalizeParts(w.damageComponents),dp:w.nativePayload?.DpDamage||0};
}
export function applyDamageProfile(w){
 w.damageComponents=normalizeParts(w.damageComponents);if(w.explosionDamageComponents)w.explosionDamageComponents=normalizeParts(w.explosionDamageComponents);
 for(const [kind,group]of Object.entries(w.damageProfile||{})){
 if(!group.components)throw Error('Invalid damage profile');
 group.components=normalizeParts(group.components);
 if(!['direct','area','charged'].includes(kind)||!group.components||!Number.isFinite(group.dp)||group.dp<0)throw Error('Invalid damage profile');
 for(const[k,v]of Object.entries(group.components))if(!DAMAGE_TYPES[k]||!Number.isFinite(v)||v<0)throw Error('Invalid typed damage');
 const amount=total(group.components);w.nativePayload??={};
 if(kind==='direct'){w.damageComponents={...group.components};w.damagePerShot=amount;w.nativePayload.DpDamage=group.dp;for(const c of w.combos||[])c.dpDamage=group.dp;}
 if(kind==='area'){w.explosionDamage=amount;w.explosionDamageComponents={...group.components};w.explosionDp=group.dp;}
 if(kind==='charged'){w.fullCharge??={};w.fullCharge.damage=amount;w.fullCharge.damageComponents={...group.components};w.fullCharge.dpDamage=group.dp;}
 }
}
export function splashDamageWeapon(w){
 return {...w,areaDamage:true,damageComponents:w.explosionDamageComponents??(w.explosionDamage==null?w.damageComponents:{[w.type==='beam'?'beam':'shell']:w.explosionDamage}),nativePayload:{...w.nativePayload,DpDamage:w.explosionDp??w.nativePayload?.DpDamage??0}};
}
export function renderDamageControls(entry,parent,onchange=()=>{}){
 const w=entry.weapon,groups=['direct',...(hasAreaDamage(w)?['area']:[]),...(w.chargeSeconds?['charged']:[])];
 const section=document.createElement('div');section.className='damage-editor';parent.append(section);
 for(const kind of groups){const field=document.createElement('fieldset'),legend=document.createElement('legend');legend.textContent={direct:'直接命中伤害',area:'范围伤害',charged:'满蓄力伤害'}[kind];field.append(legend);
 const values=damageGroup(w,kind),summary=document.createElement('output');summary.textContent='合计 '+total(values.components);field.append(summary);
 const grid=document.createElement('div');grid.className='weapon-stat-grid';field.append(grid);
 for(const[key,name]of [['dp','DP 伤害'],...Object.entries(DAMAGE_TYPES)]){
 const label=document.createElement('label');label.textContent=name;const input=document.createElement('input');input.type='number';input.min=0;input.step='any';input.value=key==='dp'?values.dp:values.components[key]||0;input.dataset.damageGroup=kind;input.dataset.damageType=key;
 input.oninput=()=>{if(!input.checkValidity()||!Number.isFinite(input.valueAsNumber))return;if(key==='dp')values.dp=input.valueAsNumber;else values.components[key]=input.valueAsNumber;w.damageProfile??={};w.damageProfile[kind]=structuredClone(values);applyDamageProfile(w);if(w.parameters){if(kind==='direct')w.parameters.damage=total(values.components);if(kind==='area')w.parameters.explosionDamage=total(values.components);if(kind==='charged')w.parameters.damage2=total(values.components);}summary.textContent='合计 '+total(values.components);onchange();};label.append(input);grid.append(label);
 }section.append(field);
 }
}

export function weaponDamageSummary(w){const direct=damageGroup(w),parts=['伤害 '+total(direct.components),'DP '+direct.dp];if(hasAreaDamage(w)){const area=damageGroup(w,'area');parts.push('范围伤害 '+total(area.components),'范围 DP '+area.dp);}return parts.join(' · ');}
