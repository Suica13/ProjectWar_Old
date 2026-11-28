import {PILOT_CATALOG} from './pilot-catalog.js';
export const STAT_LABELS={shooting:'射击',melee:'格斗',defense:'防御',speed:'机动',accuracy:'命中',reaction:'反应',leadership:'指挥',awakening:'觉醒'};
export const BASE_STATS={shooting:100,melee:100,defense:100,speed:100,accuracy:100,reaction:100,leadership:80,awakening:60};
export const pointBudget=p=>80+40*p.level;
export const statCap=p=>Math.min(200,125+10*p.level);
export const remainingPoints=p=>p.type==='ACE'?0:pointBudget(p)-Object.keys(BASE_STATS).reduce((n,k)=>n+p.stats[k]-BASE_STATS[k],0);
export function normalizePilot(p){
 if(!p||typeof p.id!=='string'||!String(p.name||'').trim())return null;
 const ace=PILOT_CATALOG.aces.find(a=>a.id===p.aceId),level=Math.max(0,Math.min(ace?ace.maxLevel:8,Math.floor(Number(p.level)||0)));
 const out={id:p.id,name:String(p.name).trim().slice(0,24),type:ace?'ACE':'PMC',aceId:ace?.id||null,level,experience:Math.max(0,Math.floor(Number(p.experience)||0)),faction:ace?.faction||String(p.faction||'PMC'),portrait:ace?.icon||p.portrait,stored:!!p.stored,rewardSource:p.stored?String(p.rewardSource||'').slice(0,100):'',stats:{}};
 if(typeof out.portrait!=='string'||!(/^(pilots\/|data:image\/(png|jpeg|webp);base64,)/.test(out.portrait)))out.portrait=PILOT_CATALOG.portraits[0].icon;
 for(const k of Object.keys(BASE_STATS))out.stats[k]=ace?Math.round(ace.baseStats[k]):Math.max(BASE_STATS[k],Math.min(statCap(out),Math.floor(Number(p.stats?.[k])||BASE_STATS[k])));
 if(!ace&&remainingPoints(out)<0)out.stats={...BASE_STATS};
 return out;
}
export function normalizeBaseInventory(value){
 const seen=new Set(),pilots=(Array.isArray(value.pilots)?value.pilots:[]).map(normalizePilot).filter(p=>p&&!seen.has(p.id)&&seen.add(p.id));
 return {pilots,storageItems:(Array.isArray(value.storageItems)?value.storageItems:[]).filter(i=>i&&typeof i.id==='string'&&['parts','items','materials'].includes(i.category)&&Number.isFinite(i.count)&&i.count>0).map(i=>({id:i.id,name:String(i.name||i.id).slice(0,80),category:i.category,count:Math.floor(i.count),description:String(i.description||'').slice(0,1000),icon:typeof i.icon==='string'&&/^(ui\/|items\/|parts\/)/.test(i.icon)?i.icon:''}))};
}
export function syncPilotAssignments(profile){
 profile.unitPilots??={};const used=new Set();
 for(const [unit,attachment]of Object.entries(profile.unitPilots)){if(!attachment.pilotId)continue;const pilot=(profile.pilots||[]).find(p=>p.id===attachment.pilotId);if(!pilot||pilot.stored||used.has(pilot.id)){delete profile.unitPilots[unit];continue;}used.add(pilot.id);profile.unitPilots[unit]={pilotId:pilot.id,name:pilot.name,portrait:pilot.portrait};}
}
export function assignPilot(profile,unit,pilotId){
 if(!pilotId){delete profile.unitPilots[unit];return;}
 const pilot=profile.pilots.find(p=>p.id===pilotId&&!p.stored);if(!pilot)throw Error('驾驶员不可配属');
 for(const [id,p]of Object.entries(profile.unitPilots))if(p.pilotId===pilotId)delete profile.unitPilots[id];
 profile.unitPilots[unit]={pilotId,name:pilot.name,portrait:pilot.portrait};
}

export function claimPilotReward(profile,id){
 const pilot=profile.pilots.find(p=>p.id===id&&p.stored);
 if(!pilot)throw Error('奖励不存在或已经领取');
 pilot.stored=false;pilot.rewardSource='';
 return pilot;
}
export function grantPilotReward(profile,pilot,source){
 const clean=normalizePilot({...pilot,stored:true,rewardSource:source});
 if(!clean)throw Error('驾驶员奖励无效');
 profile.pilots??=[];
 if(profile.pilots.some(p=>p.id===clean.id))return false;
 profile.pilots.push(clean);return true;
}
