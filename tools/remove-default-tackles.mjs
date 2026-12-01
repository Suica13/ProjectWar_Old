import fs from 'node:fs';
const root='data/armaments',tackle=v=>typeof v==='string'&&/^Common_Push/.test(v),save=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
// Remove old default equipment, candidates and presets, without touching geometry.
function clean(v){
 if(Array.isArray(v))return v.filter(x=>!tackle(x)&&!tackle(x?.key)&&!tackle(x?.weapon)).map(clean);
 if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).filter(([k,x])=>!tackle(k)&&!tackle(x)).map(([k,x])=>[k,clean(x)]));
 return v;
}
let changed=0;
for(const f of fs.readdirSync(root+'/units')){
 const p=root+'/units/'+f,old=JSON.parse(fs.readFileSync(p,'utf8')),removed=new Set(Object.entries({...old.handheldSlots,...old.fixedSlots}).filter(([,v])=>tackle(v)).map(([k])=>Number(k))),c=clean(old);
 for(const slots of Object.values(c.kitMainSlots||{}))for(let i=slots.length-1;i>=0;i--)if(removed.has(slots[i]))slots.splice(i,1);
 for(const [kit,slot]of Object.entries(c.kitSlots||{}))if(removed.has(slot))c.kitSlots[kit]=Number(Object.keys(c.handheldSlots||{})[0]||0);
 if(JSON.stringify(old)!==JSON.stringify(c)){save(p,c);changed++;}
}
const p=root+'/weapons/Common_Push_A.json',base=JSON.parse(fs.readFileSync(p,'utf8'));delete base.compatibleUnits;save(p,base);
const second=structuredClone(base);second.id='Common_Push_A_Lv2';second.weapon.level=2;second.name='\u51b2\u649e Lv2';second.weapon.name=second.name;delete second.libraryNumber;
second.weapon.damagePerShot=6500;second.weapon.damageComponents={melee:3250,meleeShell:3250};
second.weapon.levelSource='Units/BattleUnits/Weapon/Cqb/Common_Push_A_Lv2.gw';
for(const [lang,name]of Object.entries({zh:'\u51b2\u649e Lv2',en:'Body Tackle Lv2',ja:'\u4f53\u5f53\u305f\u308a Lv2'}))second.weapon.localization[lang]={name};
save(root+'/weapons/'+second.id+'.json',second);
console.log({unitsCleaned:changed});
