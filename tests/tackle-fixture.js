// Explicit equipment fixture: production units deliberately have no default tackle.
import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
export function withEquippedTackle(){
 const a=readArmory(),c=a.units.RGM_79;
 c.fixedSlots[Math.max(...Object.keys({...c.handheldSlots,...c.fixedSlots}).map(Number))+1]='Common_Push_A';
 for(const rows of Object.values(c.kitEquipment))rows.push({key:'Common_Push_A',role:'primary',order:5});
 c.mainWeaponSlots??={};c.mainWeaponSlots[4]=['Common_Push_A'];
 return compileArmaments(JSON.parse(fs.readFileSync('public/assets/rgm79.json')),a);
}

