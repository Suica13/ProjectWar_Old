import fs from 'node:fs';const dir='data/armaments',data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));const models=[data,...Object.values(data.roster)];
const write=(file,v)=>fs.writeFileSync(file,JSON.stringify(v,null,2)+'\n');
for(const f of fs.readdirSync(dir+'/weapons')){const p=dir+'/weapons/'+f,e=JSON.parse(fs.readFileSync(p));e.mountType??='handheld';write(p,e);}
for(const m of models){const file=`${dir}/units/${m.unit.id}.json`,c=JSON.parse(fs.readFileSync(file));
 const register=(weapon,type)=>{let key=weapon.id==='none'?'Empty':weapon.id;const w=structuredClone(weapon);if(type==='fixed'){w.switchAnimation=false;w.tuning={...w.tuning,switchTime:.1};}const candidate=`${dir}/weapons/${key}.json`;if(fs.existsSync(candidate)&&JSON.stringify(JSON.parse(fs.readFileSync(candidate)).weapon)!==JSON.stringify(w))key+='@'+m.unit.id;const path=`${dir}/weapons/${key}.json`;const e=fs.existsSync(path)?JSON.parse(fs.readFileSync(path)):{id:key,name:w.name||key,sourceUnit:m.unit.id,mountType:type,compatibleUnits:[],weapon:w,presentation:{layers:[],animations:{},textures:{}}};e.compatibleUnits??=[];if(!e.compatibleUnits.includes(m.unit.id))e.compatibleUnits.push(m.unit.id);write(path,e);return key;};
 for(const [slot,w] of Object.entries(c.fixedSlots))if(typeof w!=='string')c.fixedSlots[slot]=register(w,w.disabled?'empty':w.type==='melee'?'action':'fixed');
 c.actions??=m.skills.map(w=>register(w,'action'));
 c.attributes??=Object.fromEntries(['name','stats','attackBonuses','defenses','shield','boostCapacity','mobility','combatRole'].filter(k=>m.unit[k]!=null).map(k=>[k,m.unit[k]]));write(file,c);
}
