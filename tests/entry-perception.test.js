import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {entryPose,ENTRY_STYLES} from '../public/entry-animation.js';import {botInput} from '../public/ai.js';import {MIN_ZOOM} from '../public/combat-view.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url))),step=(w,s)=>{for(let i=0;i<Math.ceil(s*60);i++)w.step(1/60)};
test('missile lock reaches all four furthest viewport edges, excludes offscreen and blocked enemies',()=>{
 for(const [dx,dy] of [[959/MIN_ZOOM,0],[-959/MIN_ZOOM,0],[0,-639/MIN_ZOOM],[0,439/MIN_ZOOM]]){
  const w=new World(data,false),a=w.add('a',false,4000,4000),b=w.add('b',false,4000+dx,4000+dy);a.team=0;b.team=1;w.equip(a,{unit:'RGM_79_G',kit:'missile_launcher'});a.x=a.y=4000;a.lock=b.id;const gun=unitData(data,a).weapons[a.primarySlot],input={aimX:b.x,aimY:b.y,viewX:0,viewY:0,aimZoom:MIN_ZOOM};w.updateMissileLock(a,gun,input,gun.lockSeconds);assert.equal(a.missileLockProgress,1);
  b.x=4000+961/MIN_ZOOM;b.y=4000;w.updateMissileLock(a,gun,input,.1);assert.equal(a.missileLockTarget,null);
 }
});
test('slide entry starts at height 75 and finishes at the unchanged landing anchor with controls gated',()=>{
 const pose=entryPose({angle:0},0),mid=entryPose({angle:0},2/3),end=entryPose({angle:0},4/3);assert.equal(pose.elevation,75);assert.equal(pose.entryOffsetX,-240);assert.equal(mid.entryOffsetX,-60);assert.equal(end.entryOffsetX,0);assert.equal(end.elevation,1);
 const w=new World(data,false,data.battleMap),a=w.add('a');w.awaitDeployment(a);w.match.phase='active';assert.ok(w.deploy('a',{unit:'RGM_79',kit:'beam_spray'}));const anchor={x:a.x,y:a.y},en=a.en;w.input('a',{x:1,fire:true,boost:true});step(w,1);assert.equal(a.entryActive,true);assert.deepEqual({x:a.x,y:a.y},anchor);assert.equal(w.projectiles.length,0);assert.equal(a.en,en);assert.equal(w.hittable(a),false);step(w,.35);assert.equal(a.entryActive,false);assert.ok(a.spawnProtectedUntil>w.time+2.8);assert.equal(a.elevation,1);assert.equal(w.events.filter(e=>e.type==='landing').length,1);assert.deepEqual({x:a.x,y:a.y},anchor);
 w.awaitDeployment(a);assert.ok(w.deploy('a',{unit:'MS_06F',kit:'machine_gun'}));assert.equal(a.elevation,50);assert.equal(a.entryActive,true);
});
test('AI captures instead of tracking unseen enemies and loses targets behind buildings',()=>{
 const w=new World(data,false),a=w.add('a',true,1000,1000),b=w.add('b',false,5000,1000);a.team=0;b.team=1;w.aiSeed=123;w.points=[{id:'near',x:1300,y:1000,radius:200,owner:null}];let input=botInput(w,a,data);assert.equal(a.aiTarget,undefined);assert.equal(a.aiObjective,'near');assert.ok(input.x>0);assert.equal(input.fire,false);
 b.x=1700;w.time=4;a.aiStyle.personality='ranged';a.aiStyle.phase=-3.9;input=botInput(w,a,data);assert.equal(a.aiTarget,b.id);assert.equal(input.aimX,b.x);assert.equal(input.fire,true);a.x=1300;input=botInput(w,a,data);
 w.map={width:6000,height:6000,obstacles:[{id:'wall',x:1500,y:1000,width:100,height:800,angle:0,hp:20000}],points:[]};w.time+=.5;input=botInput(w,a,data);assert.equal(a.aiTarget,undefined);assert.equal(input.fire,false);assert.equal(input.x,0);assert.equal(input.y,0);
 const other=new World(data,false);other.aiSeed=124;const c=other.add('a',true);botInput(other,c,data);assert.notEqual(a.aiStyle.phase,c.aiStyle.phase);
});

test('airdrop maintains descent near touchdown and smoothly blends native poses across landing',async()=>{
 const {actorLocalPose}=await import('../public/skeleton.js');
 assert.ok(entryPose({angle:0},1.9/1.5).elevation>1);
 for(const unit of [data,...Object.values(data.roster)]){
  const w=new World(data,false),a=w.add('entry',false,1000,1000,unit.unit.id);a.angle=0;a.entryAnimationStart=0;
  Object.assign(a,entryPose(a,4/3-.001));const before=actorLocalPose(data,a,4/3-.001);
  Object.assign(a,entryPose(a,4/3+.001));a.entryLandedAt=4/3;const after=actorLocalPose(data,a,4/3+.001);
  for(const bone of new Set([...Object.keys(before),...Object.keys(after)])){
   if(bone==='$space')continue;
   for(const field of ['x','y','height','dir']){const x=before[bone]?.[field]||0,y=after[bone]?.[field]||0;assert.ok(Number.isFinite(x)&&Number.isFinite(y));assert.ok(Math.abs(x-y)<2,`${unit.unit.id} ${bone}.${field}: ${x} -> ${y}`);}
  }
 }
});

test('airdrop brakes with native reverse thrust while Dom ground hover is hidden in the air',async()=>{
 const {actorLocalPose,visible}=await import('../public/skeleton.js');
 for(const model of [data,...Object.values(data.roster)]){
  const w=new World(data,false),a=w.add('a',false,1000,1000,model.unit.id);a.entryAnimationStart=0;a.angle=0;Object.assign(a,entryPose(a,1.2));assert.equal(a.moveAngle,Math.PI);
  const actual=actorLocalPose(data,a,1.2),expected=actorLocalPose(data,{...a,entryPoseSample:true,clipStart:1,locomotionStart:1},1.2);for(const bone of Object.keys(expected)){if(bone==='$space')continue;for(const field of ['x','y','dir','height'])assert.ok(Math.abs((actual[bone]?.[field]||0)-(expected[bone]?.[field]||0))<.00001);}
 }
 const model=data.roster.MS_09,a={unitId:'MS_09',hp:100,moving:true,boosting:true,elevation:8};const layers=model.unit.layers.filter(l=>l.visibleWhen?.moving||l.visibleWhen?.sustainedThrust);assert.ok(layers.length);
 for(const layer of layers){assert.ok(visible(layer,a,model));assert.equal(visible(layer,{...a,elevation:40},model),false);assert.equal(visible(layer,{...a,entryActive:true,elevation:2},model),false);}
});

test('landing blend remains continuous when it hands control back to Idle',async()=>{
 const {actorLocalPose}=await import('../public/skeleton.js'),{LANDING_SETTLE}=await import('../public/entry-animation.js');
 for(const model of [data,...Object.values(data.roster)]){const w=new World(data,false),a=w.add('a',false,1000,1000,model.unit.id);a.entryAnimationStart=0;a.entryLandedAt=4/3;a.entryActive=false;a.moving=false;a.boosting=false;
 const t=4/3+LANDING_SETTLE,p=actorLocalPose(data,a,t-.0001),q=actorLocalPose(data,a,t+.0001);
 for(const bone of Object.keys(p)){if(bone==='$space')continue;for(const f of ['x','y','height','dir'])assert.ok(Math.abs((p[bone]?.[f]||0)-(q[bone]?.[f]||0))<.5,model.unit.id+' '+bone+'.'+f);}
 }
});

test('height scales units and muzzle offsets consistently; redeployment uses height 50',async()=>{
 const {elevationScale}=await import('../public/elevation-presentation.js'),{muzzlePosition}=await import('../public/skeleton.js');
 assert.equal(elevationScale({elevation:1}),1);assert.ok(elevationScale({elevation:30})>elevationScale({elevation:15}));assert.ok(elevationScale({elevation:15})>1);
 assert.equal(entryPose({angle:0,entryHeight:50},0).elevation,50);assert.equal(entryPose({angle:0},0).elevation,75);
 const w=new World(data,false),a=w.add('a',false,1000,1000);a.elevation=1;const p=muzzlePosition(data,a,a.slot,0);a.elevation=30;const q=muzzlePosition(data,a,a.slot,0),ratio=elevationScale(a);
 assert.ok(Math.abs(q.x-a.x-(p.x-a.x)*ratio)<.0001);assert.ok(Math.abs(q.y-a.y-(p.y-a.y)*ratio)<.0001);
});
