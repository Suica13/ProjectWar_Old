export const names={libraryNumber:"\u6b66\u5668\u5e8f\u53f7",wip:'WIP \u5f00\u53d1\u4e2d\uff08\u4e0d\u8fdb\u5165\u53d1\u5e03\u7248\uff09',adaptability:'\u9002\u5e94\u6027',ground:'\u5730\u9762',space:'\u5b87\u5b99',water:'\u6c34\u4e2d',air:'\u7a7a\u4e2d',atmosphere:'\u5927\u6c14\u5c42',combatRole:'\u5355\u4f4d\u5c5e\u6027',shooting:'\u5c04\u51fb',melee:'\u683c\u6597',shell:'\u5b9e\u5f39',beam:'\u5149\u675f',dp:'DP',percent:'\u767e\u5206\u6bd4',flat:'\u56fa\u5b9a\u503c',hp:'耐久',en:'EN',cost:'COST',costIncrement:'COST 增加量',boostCapacity:'推进器',name:'名称',stats:'基础属性',defenses:'抗性',attackBonuses:'伤害加成',shield:'盾牌',attributes:'机体属性',damagePerShot:'单发伤害',damageComponents:'伤害组成',DpDamage:'DP 伤害',tuning:'武器参数',interval:'射击间隔（秒）',reload:'换弹时间（秒）',magazine:'弹匣容量',speed:'速度',range:'射程',switchTime:'切换时间（秒）',switchAnimation:'切换动画',energyCost:'射击 EN',reloadEnergy:'换弹 EN',chargeSeconds:'蓄力时间（秒）',lockSeconds:'锁定时间（秒）',heat:'过热参数',perShot:'每发过热',recovery:'恢复速度',overheatRecovery:'过热恢复',weapon:'武器属性',kits:'武器套件'};

export function editFields(obj,parent,prefix='',change=()=>{}){
 for(const[key,value]of Object.entries(obj||{})){
  if(value===null||value===undefined)continue;
  if(prefix.startsWith('weapon.')&&(['boundEquipment','mobilityModifierVersion','blockWhilePrimaryFiring','counter','meleeMotion','boostLungeSpeedPercent','boostLungeHeat','movementPenaltyPercent','boostSpeedPenalty','turnSpeedPenalty','damageProfile','damagePerShot','damageComponents','explosionDamage','explosionDamageComponents','explosionDp'].includes(key)||key==='DpDamage'||(prefix.endsWith('fullCharge.')&&['damage','dpDamage'].includes(key))))continue;
  if(typeof value==='object'){
   const d=document.createElement('details'),summary=document.createElement('summary');summary.textContent=names[key]||key;d.append(summary);parent.append(d);
   if(Array.isArray(value)){const t=document.createElement('textarea');t.value=JSON.stringify(value,null,2);t.dataset.path=prefix+key;t.onchange=()=>{try{obj[key]=JSON.parse(t.value);t.setCustomValidity('');change(prefix+key,obj[key]);}catch{t.setCustomValidity('Invalid JSON');t.reportValidity();}};d.append(t);}
   else editFields(value,d,prefix+key+'.',change);continue;
  }
  const label=document.createElement('label'),input=document.createElement('input');label.textContent=names[key]||key;input.dataset.path=prefix+key;
  input.type=typeof value==='boolean'?'checkbox':typeof value==='number'?'number':'text';input.step='any';if(input.type==='checkbox')input.checked=value;else input.value=value;input.disabled=key==='id';
  input.oninput=()=>{if(input.type==='number'&&(!input.value||!Number.isFinite(input.valueAsNumber))){input.setCustomValidity('Invalid number');return;}input.setCustomValidity('');obj[key]=input.type==='checkbox'?input.checked:input.type==='number'?input.valueAsNumber:input.value;change(prefix+key,obj[key]);};label.append(input);parent.append(label);
 }
}
