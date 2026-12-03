import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {presentEntry,entryPose} from '../public/entry-animation.js';
import {SnapshotTimeline} from '../public/network-motion.js';
import {ProjectileTrails} from '../public/projectile-trails.js';
import {CombatEffects} from '../public/effects.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('opening and redeployment are continuous at 120 FPS with sparse, jittered snapshots',()=>{
 for(const start of [11,80]){
  const timeline=new SnapshotTimeline();let previous=Infinity,offset=Infinity;
  const actor={id:'a',hp:100,unitId:'RGM_79',x:1000,y:1000,angle:0,entryAnimationStart:start,...entryPose({angle:0},0)};
  const initialElevation=actor.elevation;timeline.push({time:start,actors:[actor]},0);
  for(let frame=1;frame<=160;frame++){
   const now=frame*1000/120;
   if(frame%12===0)timeline.push({time:start+now/1000-.04,actors:[actor]},now);
   const shown=presentEntry(actor,timeline.presentationTime(now));
   assert.ok(shown.elevation<previous);assert.ok(Math.abs(shown.entryOffsetX)<offset);
   previous=shown.elevation;offset=Math.abs(shown.entryOffsetX);
   assert.equal(actor.elevation,initialElevation,'rendering does not mutate server state');
  }
  const landed=presentEntry(actor,start+4/3);assert.equal(landed.elevation,1);assert.equal(landed.entryActive,false);assert.equal(landed.entryLandedAt,start+4/3);
 }
});
test('smoke trails retain curved geometry with at most eight textured draws per missile per frame',()=>{
 const model=data.roster.RGM_79_G,slot=model.weapons.findIndex(w=>w.category==='missile'),texture=model.weapons[slot].projectile.trail.texture;
 let calls=0;const ctx={save(){},restore(){},translate(){},rotate(){},drawImage(){calls++},globalAlpha:1};
 const trails=new ProjectileTrails(data,{[texture]:{}}),p={id:1,unitId:model.unit.id,slot,x:0,y:0,angle:0,speed:720,life:5,t:0};
 for(let frame=0;frame<144;frame++){p.x=frame*5;p.y=20*Math.sin(frame/30);const before=calls;trails.draw(ctx,[p],frame/144);assert.ok(calls-before<=8);}
 assert.ok(trails.records.get(1).points.length>8);assert.equal(model.weapons[slot].projectile.trail.alpha,.35);
});
test('expired offscreen effects are removed immediately instead of waiting five seconds',()=>{
 const effects=new CombatEffects(data,{},{}),id=Object.keys(data.effects).find(id=>id.includes('MG_Fire'));
 assert.ok(id);effects.events.set(1,{id:1,type:'hit',effect:id,x:99999,y:99999,t:0});
 effects.draw({save(){},restore(){}},[],4,null,false,()=>false);assert.equal(effects.events.size,0);
});
