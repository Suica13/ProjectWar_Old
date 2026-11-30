import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {readArmory,compileArmaments} from '../tools/build-armaments.mjs';
import {movementVelocity} from '../public/simulation.js';
const source=JSON.parse(fs.readFileSync('public/assets/rgm79.json')),armory=readArmory(),built=compileArmaments(source,armory);


test('same charged rifle on imported units shares charge presentation; explicit overrides win',()=>{
 const c=structuredClone(armory),key='EF_RX_77_2_BR';
 assert.ok(c.weapons[key]);c.weapons[key].weapon.parameters.interval=2.25;
 const data=compileArmaments(source,c),w=data.roster.RX_77_3.weapons.find(w=>w.id==='EF_RX_77_2_BR');
 assert.equal(w.chargeSeconds,2);assert.equal(w.fireMode,'charge');assert.equal(w.chargeFullEffect,'Beam_Charge_4_Pink');assert.equal(w.tuning.interval,2.25);
});
