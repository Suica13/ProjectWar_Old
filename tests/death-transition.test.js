import {test} from 'node:test';import assert from 'node:assert/strict';import {deathTransitionState} from '../public/death-transition.js';
const data={presentation:{deathDelay:1,deathTransition:{duration:1,hold:2,fade:1,frames:1,crackTextures:['crack']}}};
test('waiting for first sortie never triggers death overlay',()=>{assert.equal(deathTransitionState(data,{hp:0,awaitingSortie:true,deathPending:false,explosionAt:null,clipStart:0},1),null);});
test('actual death retains cracks and blackout while awaiting redeployment',()=>{const actor={hp:0,awaitingSortie:true,deathPending:true,explosionAt:2,clipStart:1,exploded:false};assert.ok(deathTransitionState(data,actor,1.5).crackAlpha>0);actor.exploded=true;assert.equal(deathTransitionState(data,actor,3.1).darkness,1);});
