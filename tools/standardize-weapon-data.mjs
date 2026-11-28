import {readArmory} from './build-armaments.mjs';
import {resolveWeaponTemplates} from '../public/weapon-templates.js';
import fs from 'node:fs';
import {initializeWeaponDefaults} from '../public/weapon-import-defaults.js';
const templates=JSON.parse(fs.readFileSync('data/armaments/templates.json'));
const before=resolveWeaponTemplates(readArmory());
let changed=0,charged=0;
for(const file of fs.readdirSync('data/armaments/weapons').filter(f=>f.endsWith('.json'))){
 const path='data/armaments/weapons/'+file,e=JSON.parse(fs.readFileSync(path)),effective=before.weapons[file.slice(0,-5)]?.weapon;
 if(effective?.chargeSeconds){e.weapon=structuredClone(effective);e.weapon.balanceTemplate='charge-preserved';charged++;}
 else if(initializeWeaponDefaults(e,templates.importDefaults))changed++;
 fs.writeFileSync(path,JSON.stringify(e,null,2)+'\n');
}
for(const file of fs.readdirSync('data/armaments/units').filter(f=>f.endsWith('.json'))){
 const path='data/armaments/units/'+file,u=JSON.parse(fs.readFileSync(path));u.wip=u.unit!=='RGM_79_G';fs.writeFileSync(path,JSON.stringify(u,null,2)+'\n');
}
console.log({changed,charged});
