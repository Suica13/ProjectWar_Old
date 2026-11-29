import test from 'node:test';import assert from 'node:assert/strict';
import {replacementKeys,loadoutSpec,replaceMainWeapon} from '../public/weapon-loadout.js';
test('slot candidates stay independent across empty slots and reject cross-slot equipment',()=>{
 const loadoutLibrary=Object.fromEntries(['a','b','x','y','other'].map(k=>[k,{portable:true,weapon:{type:'shell',tuning:{}}}]));
 const base={loadoutLibrary,weaponReplacements:{0:['x'],4:['y']},weaponLoadouts:{test:{main:['a','b'],mainOrders:[1,5],secondary:[],actions:[]}}};
 assert.deepEqual(replacementKeys(base,'a',0,1),['a','x']);assert.deepEqual(replacementKeys(base,'b',1,5),['b','y']);
 assert.deepEqual(replacementKeys(base,'a',1,2),['a']);
 assert.ok(loadoutSpec(base,replaceMainWeapon(base,'test',1,'y')));
 assert.equal(loadoutSpec(base,'slots:'+JSON.stringify(['test',['a','x']])),null);
 assert.throws(()=>replaceMainWeapon(base,'test',1,'x'));
 base.weaponReplacements[0].push('other');assert.deepEqual(replacementKeys(base,'b',1,5),['b','y']);
});
