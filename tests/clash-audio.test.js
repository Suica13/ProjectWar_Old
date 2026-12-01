import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {BattleAudio} from '../public/audio.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('one electrical loop per pair, stopped on interruption, mute and silence',()=>{
 const audio=new BattleAudio(structuredClone(data));let plays=0,stops=0;
 audio.play=()=>{plays++;return {stop(){stops++;}};};
 const a={id:'a',hp:100,x:100,y:100,clash:{id:'pair',other:'b',contactX:20,contactY:0}},b={id:'b',hp:100,x:140,y:100,clash:{id:'pair',other:'a',contactX:-20,contactY:0}};
 audio.update([a,b],a,0,true);audio.update([a,b],a,.1,true);assert.equal(plays,1);assert.equal(audio.clashLoops.size,1);
 b.stun='daze';audio.update([a,b],a,.2,true);assert.equal(stops,1);b.stun=null;
 audio.update([a,b],a,.3,true);audio.update([a,b],a,.4,false);assert.equal(stops,2);
 audio.update([a,b],a,.5,true);audio.silence();assert.equal(stops,3);assert.equal(audio.clashLoops.size,0);
 assert.notEqual(audio.data.audio.meleeClashWin,audio.data.audio.chargeReady);
 assert.deepEqual(fs.readFileSync('public/assets/'+audio.data.audio.meleeClashWin.file),fs.readFileSync('public/assets/'+audio.data.audio.chargeReady.file));
});
