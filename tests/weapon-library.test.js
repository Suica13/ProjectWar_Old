import {test} from 'node:test';
import assert from 'node:assert/strict';
import {weaponUsers} from '../public/editor-model.js';
import {shieldStats} from '../public/armament-info.js';
test('weapon usage covers presets, transformed equipment and independent candidates',()=>{
 const unit=extra=>({attributes:{name:'Test'},kits:[],...extra});
 const a={units:{default:unit({acquisitionPreset:[{key:'gun'}]}),ai:unit({aiPresets:[{rows:[{key:'gun'}]}]}),form:unit({transformedEquipment:{base:[{key:'gun'}]}}),candidate:unit({mainWeaponSlots:{1:['gun']}}),other:unit({mainWeaponSlots:{1:['other']}})}};
 assert.deepEqual(weaponUsers(a,'gun').map(u=>u.id),['default','ai','form','candidate']);
 assert.deepEqual(weaponUsers(a,'gun')[1].uses,['AI 预设']);
});
test('unequipped shields remain discoverable through candidates and expose defenses',()=>{
 const a={units:{u:{attributes:{},defaultShield:null,shieldId:'shield',shieldCandidates:['shield']}}};
 assert.deepEqual(weaponUsers(a,'shield',true)[0].uses,['可替换']);
 const stats=Object.fromEntries(shieldStats({hp:8000,defenses:{shell:{percent:10,flat:20}},hitbox:{width:14,length:62}}));
 assert.equal(stats['耐久'],8000);assert.equal(stats['实弹抗性'],'10%');assert.equal(stats['实弹固定减伤'],20);
});
