import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {CombatEffects} from '../public/effects.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('beam guns use small native trails and impacts across all units',()=>{
 let checked=0;
 for(const model of [data,...Object.values(data.roster)])for(const w of model.weapons){
  if(w.category!=='beam_gun'||!/^EF_(BeamSprayGun|BeamGun)(?:_|$)/.test(w.id))continue;
  assert.match(w.projectile.texture,/Beam_1(?:_Yellow)?\.png$/);
  assert.match(w.projectile.trail.texture,/Beam_TrailLine_1_S_/);
  assert.match(w.hitEffect,/Beam_Hit_1_S_/);
  assert.equal(w.projectile.trail.lifetime,5/60);
  assert.ok(data.effects[w.hitEffect]);checked++;
 }
 assert.ok(checked>0);
});
test('capture score plays local feedback once and ignores remote, stale or muted events',()=>{
 const played=[],audio={play:(...args)=>played.push(args)},listener={id:'me'};
 const fx=new CombatEffects(data,{},audio);
 const event={id:1,type:'capture',actor:'me',t:10,points:200};
 fx.ingest([event],10,listener,true);fx.ingest([event],10.1,listener,true);
 fx.ingest([{...event,id:2,actor:'other'},{...event,id:3,t:1}],10,listener,true);
 fx.ingest([{...event,id:4}],10,listener,false);
 assert.equal(played.length,1);assert.equal(played[0][0],data.audio.kill);
});
