import {normalizeEquipmentPenalties} from './equipment-penalties.js';
import {renderDamageControls} from './damage-profile.js';
// Curated weapon controls shared by the in-game and standalone editors.
export const PARAMETER_KINDS={
 he_mg_auto:'高爆弹机枪 · 全自动',he_mg_burst:'高爆弹机枪 · 三连发',
 grenade:'手雷 · 单发投掷',
 mg_auto:'机枪 · 全自动',mg_burst:'机枪 · 连发',mg_semi:'机枪 · 半自动',
 bazooka:'火箭筒 · 半自动',hand_cannon:'手持加农炮 · 半自动',shoulder_cannon:'肩部加农炮 · 半自动',
 missile:'导弹发射器 · 半自动',beam_rifle:'光束步枪 · 半自动过热式',beam_gun:'光束枪 · 半自动过热式',
 shotgun:'霰弹枪 · 半自动',charge_beam:'蓄力光束步枪 · 两阶段过热式',panzerfaust:'甲拳弹 · 半自动',
 mortar:'迫击炮 · 连发',leg_missile:'腿部导弹 · 连发',arm_beam:'腕部光束枪 · 连发过热式',
 arm_grenade:'腕部榴弹发射器 · 连发',chest_mg:'胸部机枪 · 序列连发',head_vulcan:'头部火神炮 · 序列连发',
 shell_sniper:'实弹狙击枪 · 半自动',beam_sniper:'光束狙击枪 · 半自动过热式',
 beam_shotgun:'光束霰弹枪 · 过热式',mine:'地雷 · 原地放置',shoulder_gatling:'肩部加特林 · 全自动'};
export function parameterKind(entry){
 const w=entry.weapon,id=w.id||'',c=w.category;
 if(w.parameters?.kind)return w.parameters.kind==='arm_grenade'&&/^Common_Grenade_/.test(id)?'grenade':w.parameters.kind;
 if(c==='grenade'||/^Common_Grenade_/.test(id))return 'grenade';
 if(w.type==='melee'||w.projectile?.tether||w.flame||/Flamethrower/.test(id))return null;
 if(w.mortar)return 'mortar';
 if(/Mine|Landmine/i.test(id))return 'mine';
 if(c==='sniper')return w.type==='beam'?'beam_sniper':'shell_sniper';
 if(w.chargeSeconds)return 'charge_beam';
 if(/Vulcan/.test(id)&&(w.muzzle?.bone==='Head'||w.muzzle?.mounts?.some(m=>m.bone==='Head')))return 'head_vulcan';
 if(/ChestMG/.test(id))return 'chest_mg';
 if(/ArmBR/.test(id))return 'arm_beam';
 if(/ArmGL/.test(id))return 'arm_grenade';
 if(/LegMS/.test(id))return 'leg_missile';
 if(/Panzerfaust/.test(id))return 'panzerfaust';
 if(/Gatling/.test(id)&&entry.mountType==='fixed')return 'shoulder_gatling';
 if(c==='missile')return 'missile';
 if(c==='shell_shotgun')return 'shotgun';
 if(c==='beam_shotgun')return 'beam_shotgun';
 if(c==='he_machine_gun')return w.fireMode==='burst'?'he_mg_burst':'he_mg_auto';
 if(c==='machine_gun')return w.fireMode==='semi'?'mg_semi':w.fireMode==='burst'?'mg_burst':'mg_auto';
 if(c==='bazooka'&&w.type!=='beam')return 'bazooka';
 if(c==='cannon'&&w.type!=='beam')return entry.mountType==='fixed'?'shoulder_cannon':'hand_cannon';
 if(w.type==='beam')return c==='beam_gun'?'beam_gun':'beam_rifle';
 if(/Grenade/.test(id))return 'grenade';
 return null;
}
const heatKinds=new Set(['beam_rifle','beam_gun','charge_beam','arm_beam','beam_sniper','beam_shotgun']);
const burstKinds=new Set(['he_mg_burst','mg_burst','leg_missile','arm_beam','arm_grenade','chest_mg','head_vulcan','mortar']);
const explosiveKinds=new Set(['he_mg_auto','he_mg_burst','grenade','bazooka','hand_cannon','shoulder_cannon','missile','panzerfaust','mortar','leg_missile','arm_grenade','mine']);
export const PARAMETER_LABELS={
 interval:'发射间隔（秒）',burstInterval:'连发间隔（秒）',count:'发射次数',damage:'子弹伤害',
 speed:'子弹速度',lifetime:'子弹寿命（秒）',spread:'子弹散布 / 开火偏移（度）',
 magazine:'弹匣容量（0 = 无限）',reload:'换弹时间（秒）',switchTime:'切换时间（秒）',reloadEN:'换弹 EN',shotEN:'射击 EN',
 hold:'射击后保持动画（秒）',explosionRadius:'爆炸范围',explosionDamage:'范围伤害',
 lock:'锁定时间（秒）',turn:'子弹旋转速度（度/秒）',tracking:'跟踪时间（秒）',
 durability:'导弹耐久',vulnerable:'可拦截该导弹的武器',pellets:'子弹数量',pelletSpread:'散布角度（度）',
 charge:'蓄力时间（秒）',damage2:'子弹伤害 · 二阶段',speed2:'子弹速度 · 二阶段',
 lifetime2:'子弹寿命 · 二阶段（秒）',spread2:'子弹散布 · 二阶段（度）',
 heat:'每发过热率（%）',heat2:'每发过热率 · 二阶段（%）',recovery:'过热恢复速度（%/秒）',
 overheatedRecovery:'过热状态恢复速度（%/秒）',scope:'额外视野距离（%）',
 artilleryRange:'战术地图发射范围',fallTime:'炮弹落地时间（秒）',fuse:'引信范围'};
export const INTERCEPT_TYPES={melee:'格斗',vulcan:'火神炮',machine_gun:'机枪',beam:'光束弹',shell:'实弹',missile:'导弹'};
export function parameterFields(kind){
 if(!PARAMETER_KINDS[kind])return [];
 const fields=['interval'];if(burstKinds.has(kind)&&kind!=='mortar')fields.push('burstInterval','count');
 fields.push('damage');
 if(explosiveKinds.has(kind))fields.push('explosionRadius','explosionDamage');
 if(kind==='mortar')fields.push('artilleryRange','fallTime','spread');
 else{fields.push('speed','lifetime','spread');}
 if(['missile','leg_missile'].includes(kind))fields.push('lock','turn','tracking','durability','vulnerable');
 if(['shotgun','beam_shotgun'].includes(kind))fields.push('pellets','pelletSpread');
 if(kind==='charge_beam')fields.push('damage2','speed2','lifetime2','spread2','charge');
 if(heatKinds.has(kind)){fields.push('heat');if(kind==='charge_beam')fields.push('heat2');fields.push('recovery','overheatedRecovery');}
 else fields.push('magazine','reload','reloadEN');
 fields.push('switchTime','shotEN');if(kind==='mine')fields.push('fuse');else fields.push('hold');
 if(kind.endsWith('sniper'))fields.push('scope');
 return fields;
}
export function weaponParameters(entry){
 const w=entry.weapon,t=w.tuning||{},p=w.projectile||{},n=w.nativePayload||{},kind=parameterKind(entry);
 const life=t.lifetime??(t.range||1500)/(t.speed||1800)*(w.id==='ZN_MS_09_ChestBeam'?1:1.25)*(w.category==='cannon'?1.25:1);
 const nativeCount=(w.attack?.steps||[]).reduce((n,s)=>n+(s.shots||0),0);
 const count=w.parameters?.count??(burstKinds.has(kind)?w.mortar?.count??Math.max(w.burst?.count||1,w.volley?.count||1,nativeCount):1);
 return {kind,interval:t.interval??1,burstInterval:w.mortar?.schedule?.length>1?(w.mortar.schedule.at(-1).time-w.mortar.schedule[0].time)/(w.mortar.schedule.length-1):w.burst?.interval||w.volley?.interval||.1,count,
 damage:w.damagePerShot??Object.values(w.damageComponents||{}).reduce((a,b)=>a+b,0),
 speed:t.speed??1800,lifetime:life,spread:w.mortar?Math.atan((w.mortar.radius||0)/(w.mortar.range||3200))*180/Math.PI:p.spreadAngle??w.duel?.spreadAngle??0,
 magazine:t.magazine??1,reload:t.reload??2.5,switchTime:t.switchTime??.5,reloadEN:w.reloadEnergy??0,shotEN:w.energyCost??0,hold:w.shotHold??2,
 explosionRadius:Math.max(n.ProjectileExplosionRange||0,n.ProjectileBlastRange||0)*2.6||(explosiveKinds.has(kind)?156:0),explosionDamage:w.explosionDamage??w.damagePerShot??0,
 lock:w.lockSeconds??3,turn:(p.homingTurnRate??2.8)*180/Math.PI,tracking:p.trackingSeconds??p.wireSeconds??life,
 durability:p.hp??100,vulnerable:p.interceptedBy??['melee','vulcan'],pellets:w.pellets??8,pelletSpread:p.spreadDegrees??24,
 charge:w.chargeSeconds??2,damage2:w.fullCharge?.damage??(w.damagePerShot||0)*1.5,
 speed2:w.fullCharge?.speed??(t.speed||1800)*1.25,lifetime2:w.fullCharge?.lifetime??life,spread2:w.fullCharge?.spread??p.spreadAngle??w.duel?.spreadAngle??0,
 heat:w.heat?.perShot??30,heat2:w.heat?.fullCharge??90,recovery:w.heat?.recovery??7.5,overheatedRecovery:w.heat?.overheatRecovery??10,
 scope:w.scopeExtraPercent??45.7142857143,artilleryRange:w.mortar?.range??3200,fallTime:w.mortar?.delay??3,fuse:w.mine?.fuseRadius??64,
 ...w.parameters,kind};
}
function setDamage(w,value){
 const parts=w.damageComponents||{},sum=Object.values(parts).reduce((a,b)=>a+b,0);
 w.damagePerShot=value;w.damageComponents=sum?Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,v/sum*value])):{[w.type==='beam'?'beam':'shell']:value};
}
export function applyWeaponParameters(entry){
 const w=entry.weapon;
 const icon={shoulder_cannon:'ShellCannon_2',beam_sniper:'BeamSniperRifle_1',shell_sniper:'ShellSniperRifle_1'}[parameterKind(entry)];if(icon)w.icon='ui/weapon-icons/'+icon+'.png';
 if(!w.parameters){
  const kind=parameterKind(entry);
  if(kind==='shoulder_gatling')w.firingMoveMultiplier=.5;
  if(!w.nativeMissileCycle&&['chest_mg','arm_beam','arm_grenade','leg_missile'].includes(kind)&&!/^Common_Grenade_/.test(w.id)){
   const s=weaponParameters(entry),mounts=Math.max(1,w.muzzle?.mounts?.length||1,(w.muzzle?.alternatingOffsetX||w.muzzle?.mounts?.some(m=>m.alternatingOffsetX))?2:1);
   w.fireCycle=Array.from({length:s.count},(_,i)=>({time:i*s.burstInterval,barrel:i%mounts}));
   w.volley={count:s.count,interval:s.burstInterval,schedule:w.fireCycle};w.burst={count:s.count,interval:s.burstInterval,cooldown:s.interval};
   w.fireMode=kind==='chest_mg'?'semi':'burst';
  }
  return;
 }
 const s=weaponParameters(entry),keys=parameterFields(s.kind);if(!keys.length)throw Error('Unknown weapon parameter kind');
 for(const key of keys){if(key==='vulnerable'){if(!Array.isArray(s[key])||s[key].some(v=>!INTERCEPT_TYPES[v]))throw Error('Invalid interception type');}
 else if(!Number.isFinite(s[key])||s[key]<0||['durability','speed','lifetime','lifetime2','speed2','interval','burstInterval','fallTime','charge'].includes(key)&&s[key]===0)throw Error('Invalid weapon parameter: '+key);}
 for(const key of ['count','magazine','pellets'])if(keys.includes(key)&&(!Number.isInteger(s[key])||s[key]<(key==='magazine'?0:1)))throw Error('Invalid weapon count: '+key);
 const t=w.tuning??={},p=w.projectile??={};t.interval=s.interval;t.switchTime=s.switchTime;
 const category={he_mg_auto:'he_machine_gun',he_mg_burst:'he_machine_gun',grenade:'grenade',mg_auto:'machine_gun',mg_burst:'machine_gun',mg_semi:'machine_gun',chest_mg:'machine_gun',head_vulcan:'machine_gun',shoulder_gatling:'machine_gun',bazooka:'bazooka',panzerfaust:'bazooka',hand_cannon:'cannon',shoulder_cannon:'cannon',missile:'missile',leg_missile:'missile',beam_rifle:'beam_rifle',charge_beam:'beam_rifle',beam_gun:'beam_gun',arm_beam:'beam_gun',arm_grenade:'other',shotgun:'shell_shotgun',beam_shotgun:'beam_shotgun',shell_sniper:'sniper',beam_sniper:'sniper',mine:'other',mortar:'mortar'};
 w.category=category[s.kind];w.type=heatKinds.has(s.kind)?'beam':'shell';
 if(s.kind!=='charge_beam'){delete w.chargeSeconds;delete w.fullCharge;}
 if(s.kind!=='mortar')delete w.mortar;
 if(s.kind!=='mine')delete w.mine;
 if(s.kind!=='shoulder_gatling')delete w.firingMoveMultiplier;
 w.energyCost=s.shotEN;w.shotHold=s.hold;setDamage(w,s.damage);
 t.speed=s.speed;t.lifetime=s.lifetime;p.spreadAngle=s.spread;
 // Explicit life is measured in simulation seconds, without legacy family multipliers.
 w.explicitLifetime=true;
 if(heatKinds.has(s.kind)){w.energyMode='heat';w.infiniteAmmo=true;w.heat={perShot:s.heat,recovery:s.recovery,overheatRecovery:s.overheatedRecovery};t.magazine=0;t.reload=0;}
 else{w.energyMode='magazine';w.infiniteAmmo=s.magazine===0;delete w.heat;t.magazine=s.magazine;t.reload=s.reload;w.reloadEnergy=s.reloadEN;}
 if(!explosiveKinds.has(s.kind)){delete w.explosionDamage;if(w.nativePayload){delete w.nativePayload.ProjectileExplosionRange;delete w.nativePayload.ProjectileBlastRange;}}
 if(!['missile','leg_missile'].includes(s.kind)){delete p.homingTurnRate;delete p.trackingSeconds;delete p.interceptedBy;delete p.wireSeconds;}
 if(!['shotgun','beam_shotgun'].includes(s.kind))w.pellets=1;
 if(!['shoulder_cannon','mortar'].includes(s.kind)&&!/^Common_Grenade_/.test(w.id))p.groundTarget=false;
 w.fireMode=['he_mg_auto','mg_auto','shoulder_gatling'].includes(s.kind)?'auto':s.kind==='charge_beam'?'charge':'semi';
 if(s.kind==='he_mg_burst'||s.kind==='mg_burst'||s.kind==='leg_missile'||s.kind==='arm_beam'||s.kind==='arm_grenade')w.fireMode='burst';
 const cycle=burstKinds.has(s.kind)&&s.kind!=='mortar';
 if(cycle){
  const mounts=Math.max(1,w.muzzle?.mounts?.length||1,(w.muzzle?.alternatingOffsetX||w.muzzle?.mounts?.some(m=>m.alternatingOffsetX))?2:1);
  w.fireCycle=Array.from({length:s.count},(_,i)=>({time:i*s.burstInterval,barrel:i%mounts}));
  w.volley={count:s.count,interval:s.burstInterval,schedule:w.fireCycle};
  w.burst={count:s.count,interval:s.burstInterval,cooldown:s.interval};
 }else if(s.kind!=='shoulder_cannon'&&s.kind!=='mortar'&&!(s.kind==='missile'&&w.nativeMissileCycle)){delete w.volley;delete w.fireCycle;w.burst={count:1,interval:0,cooldown:s.interval};}
 if(explosiveKinds.has(s.kind)){
  w.explosionDamage=s.explosionDamage;w.nativePayload??={};
  w.nativePayload.ProjectileExplosionRange=s.explosionRadius/2.6;w.nativePayload.ProjectileBlastRange=s.explosionRadius/2.6;w.nativePayload.ProjectileBlastDamageModifier=1;
 }
 if(['missile','leg_missile'].includes(s.kind)){w.lockSeconds=s.lock;p.hp=s.durability;p.homingTurnRate=s.turn*Math.PI/180;p.trackingSeconds=s.tracking;if(p.wireSeconds!=null)p.wireSeconds=s.tracking;p.interceptedBy=[...s.vulnerable];}
 if(['shotgun','beam_shotgun'].includes(s.kind)){w.pellets=s.pellets;p.spreadDegrees=s.pelletSpread;}
 if(s.kind==='charge_beam'){w.chargeSeconds=s.charge;w.heat.fullCharge=s.heat2;w.fullCharge={damage:s.damage2,speed:s.speed2,lifetime:s.lifetime2,spread:s.spread2};}
 if(s.kind.endsWith('sniper'))w.scopeExtraPercent=s.scope;
 if(s.kind==='mortar'){
  w.mortar={...w.mortar,range:s.artilleryRange,delay:s.fallTime,radius:Math.tan(Math.min(89,s.spread)*Math.PI/180)*s.artilleryRange,blastRadius:s.explosionRadius};
  if(!w.mortar.schedule?.length){const start=t.windup??.5;w.mortar.count=3;w.mortar.schedule=Array.from({length:3},(_,i)=>({time:start+i*1.25,barrel:i%Math.max(1,w.muzzle?.mounts?.length||1,(w.muzzle?.alternatingOffsetX||w.muzzle?.mounts?.some(m=>m.alternatingOffsetX))?2:1)}));w.mortar.channel=start+3;}
 }
 if(s.kind==='hand_cannon')p.groundTarget=false;
 if(s.kind==='shoulder_cannon'||s.kind==='mortar'||s.kind==='grenade')p.groundTarget=true;
 if(s.kind==='mine'){w.mine={fuseRadius:s.fuse};p.groundTarget=false;}
 if(s.kind==='shoulder_gatling')w.firingMoveMultiplier=.5;
}
export function interceptionClass(w){
 if(w.type==='melee')return 'melee';if(/Vulcan/.test(w.id))return 'vulcan';
 if(w.category==='missile')return 'missile';if(w.type==='beam')return 'beam';if(['machine_gun','he_machine_gun'].includes(w.category))return 'machine_gun';return 'shell';
}
export function canIntercept(missile,weapon){return (missile.projectile?.interceptedBy??['melee','vulcan']).includes(interceptionClass(weapon));}
export function renderCarryPenalty(entry,parent,onchange=()=>{}){
 normalizeEquipmentPenalties(entry.weapon);
 for(const [key,text]of [['boostSpeedPenalty','推进速度修正'],['turnSpeedPenalty','普通 / 推进转向速度修正（°/秒）']]){
 const label=document.createElement('label');label.textContent=text;const input=document.createElement('input');input.type='number';input.step='any';input.value=entry.weapon[key];input.dataset.path='weapon.'+key;input.title='负数降低，正数提高；装备武器与盾牌的修正相加';input.oninput=()=>{if(input.checkValidity()&&Number.isFinite(input.valueAsNumber)){entry.weapon[key]=input.valueAsNumber;onchange();}};label.append(input);parent.append(label);
 }
}
export function renderMeleeLunge(entry,parent,onchange=()=>{}){
 const w=entry.weapon;if(w.type!=='melee'||w.actionWeapon||w.id?.startsWith('Common_Push')||w.projectile?.tether)return;
 for(const [key,labelText,value]of [['boostLungeSpeedPercent','首段推进格斗提速（%）',50],['boostLungeHeat','首段推进格斗额外热量（点）',10]]){
  const label=document.createElement('label'),input=document.createElement('input');label.textContent=labelText;input.type='number';input.min='0';input.step='any';input.value=w[key]??value;input.dataset.path='weapon.'+key;
  input.oninput=()=>{if(input.checkValidity()&&Number.isFinite(input.valueAsNumber)){w[key]=input.valueAsNumber;onchange();}};label.append(input);parent.append(label);
 }
}
export const COUNTER_BRANCHES={single:'单手',dual:'双持',unarmedTackle:'徒手（冲撞）'};
function renderMeleeBranches(entry,parent,onchange){
 const w=entry.weapon;if(w.type!=='melee'||w.actionWeapon)return;
 const field=(obj,key,text,min=0,max=10000)=>{const label=document.createElement('label'),input=document.createElement('input');label.textContent=text;input.type='number';input.min=min;input.max=max;input.step='any';input.value=obj[key];input.dataset.path='weapon.'+(obj===w.counter?'counter.':'meleeMotion.')+key;input.oninput=()=>{if(input.checkValidity()&&Number.isFinite(input.valueAsNumber)){obj[key]=input.valueAsNumber;onchange();}};label.append(input);parent.append(label);};
 if(w.counter){const label=document.createElement('label'),select=document.createElement('select');label.textContent='格斗反击分支';select.dataset.path='weapon.counter.branch';select.add(new Option('不启用反击','none'));for(const [id,text]of Object.entries(COUNTER_BRANCHES))select.add(new Option(text,id));select.value=w.counter.enabled?w.counter.branch:'none';select.onchange=()=>{w.counter.enabled=select.value!=='none';if(w.counter.enabled)w.counter.branch=select.value;onchange();};label.append(select);parent.append(label);field(w.counter,'damageMultiplier','反击伤害倍率',0,10);field(w.counter,'stunSeconds','反击硬直（秒）',0,10);}
 if(w.meleeMotion){field(w.meleeMotion,'lungeDistance','突进位移距离',0,1000);field(w.meleeMotion,'lungeDuration','突进持续时间（秒）',.01,3);field(w.meleeMotion,'halfAngleDegrees','攻击半角（度）',1,180);}
}
export function renderWeaponParameters(entry,parent,onchange=()=>{}){
 const concurrency=document.createElement('label'),toggle=document.createElement('input');toggle.type='checkbox';toggle.checked=!!entry.weapon.blockWhilePrimaryFiring;toggle.dataset.path='weapon.blockWhilePrimaryFiring';toggle.onchange=()=>{entry.weapon.blockWhilePrimaryFiring=toggle.checked;onchange();};concurrency.append(toggle,document.createTextNode('作为副武器：主武器开火期间禁止发射'));parent.append(concurrency);
 renderMeleeBranches(entry,parent,onchange);
 renderMeleeLunge(entry,parent,onchange);
 renderCarryPenalty(entry,parent,onchange);
 const damageSection=document.createElement('div');parent.append(damageSection);
 const renderDamage=()=>{damageSection.replaceChildren();renderDamageControls(entry,damageSection,onchange);};renderDamage();
 const kind=parameterKind(entry);if(!kind)return false;
 const costLabel=document.createElement('label');costLabel.textContent='COST 增加量';const costInput=document.createElement('input');costInput.type='number';costInput.min='0';costInput.step='1';costInput.value=entry.weapon.costIncrement||0;costInput.dataset.path='weapon.costIncrement';costInput.oninput=()=>{if(costInput.checkValidity()&&Number.isFinite(costInput.valueAsNumber)){entry.weapon.costIncrement=costInput.valueAsNumber;onchange();}};costLabel.append(costInput);parent.append(costLabel);
 const section=document.createElement('div');section.className='weapon-parameter-form';parent.append(section);
 const render=()=>{
  section.replaceChildren();const current=weaponParameters(entry),mode=document.createElement('select');
  mode.dataset.parameter='kind';
  for(const [id,name]of Object.entries(PARAMETER_KINDS)){const o=document.createElement('option');o.value=id;o.textContent=name;mode.append(o);}
  mode.value=current.kind;mode.onchange=()=>{entry.weapon.parameters={...current,kind:mode.value};applyWeaponParameters(entry);renderDamage();onchange();render();};
  section.append(mode);
  for(const key of parameterFields(current.kind).filter(k=>!['damage','damage2','explosionDamage'].includes(k))){
   const label=document.createElement('label');label.textContent=key==='interval'&&['he_mg_auto','mg_auto','mg_semi','beam_rifle','beam_gun','shotgun','charge_beam','beam_shotgun'].includes(current.kind)?'连发间隔（秒）':PARAMETER_LABELS[key];
   if(current.kind==='charge_beam'&&['damage','speed','lifetime','spread','heat'].includes(key))label.textContent+=' \u00b7 \u4e00\u9636\u6bb5';
   if(key==='vulnerable'){
    for(const[id,name]of Object.entries(INTERCEPT_TYPES)){const l=document.createElement('label'),i=document.createElement('input');i.type='checkbox';i.dataset.intercept=id;i.checked=current.vulnerable.includes(id);l.append(i,document.createTextNode(name));label.append(l);
     i.onchange=()=>{const values=[...label.querySelectorAll('input:checked')].map(i=>i.dataset.intercept);entry.weapon.parameters={...weaponParameters(entry),vulnerable:values};applyWeaponParameters(entry);onchange();};}
   }else{
    const input=document.createElement('input');input.type='number';input.min=['count','pellets'].includes(key)?'1':'0';input.step=['count','magazine','pellets'].includes(key)?'1':'any';
    input.value=Number(current[key].toFixed(6));input.dataset.parameter=key;input.dataset.path=key==='damage'?'weapon.damagePerShot':'weapon.parameters.'+key;
    input.oninput=()=>{const value=input.valueAsNumber;input.setCustomValidity('');if(!Number.isFinite(value)||value<Number(input.min)||!input.checkValidity()){input.setCustomValidity('请输入有效数值');return;}input.setCustomValidity('');
     const before=entry.weapon.parameters;entry.weapon.parameters={...weaponParameters(entry),[key]:value};try{applyWeaponParameters(entry);onchange();}catch(e){entry.weapon.parameters=before;input.setCustomValidity(e.message);}};
    label.append(input);
   }section.append(label);
  }
 };render();return true;
}
