import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {headMuzzleEffectPlacement,drawEffect} from '../public/effects.js';import {World,TUNING} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {actorLocalPose,transform,muzzlePosition} from '../public/skeleton.js';import {elevationScale} from '../public/elevation-presentation.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json','utf8'));
for(const id of ['RGM_79','MS_08TX','GAT_X105'])test(id+' head flash stays at alternating animated muzzle with half scale',()=>{
 const world=new World(data,false),a=world.add('p',false,1500,1500,id),m=unitData(data,a),slot=m.weapons.findIndex(w=>w.id==='Common_DoubleVulcan_MS');a.angle=.7;a.moving=true;
 const fx=headMuzzleEffectPlacement(m,a,slot,1,.2),head=transform(m.unit,{bone:'Head'},a.angle,actorLocalPose(m,a,.2));assert.equal(fx.angle,head.rotation-Math.PI/2);assert.equal(fx.scale,TUNING.scale*elevationScale(a)*.5);
 const p=muzzlePosition(data,{...a,shotBarrels:{[slot]:1}},slot,.2),moves=[],scales=[];
 const ctx={save(){},restore(){},translate(x,y){moves.push([x,y]);},rotate(){},scale(x,y){scales.push([x,y]);},drawImage(){}};
 drawEffect(ctx,data,{'effects/textures/MG_Fire_1.png':{width:64,height:32}},'MG_Fire_1',p.x,p.y,.02,fx.angle,fx.scale,true,fx.anchored);
 assert.deepEqual(moves[0],[p.x,p.y]);assert.equal(scales[0][0],fx.scale*.75);
});
test('handheld muzzle effects keep their existing placement',()=>{assert.equal(headMuzzleEffectPlacement({weapons:[{muzzle:{bone:'RightArm'}}]}, {},0,0,0),null);});

for(const id of ['RGM_79','MSM_04','MS_08TX','GAT_X105','GAT_X207'])test(id+' vulcan muzzle is ahead of head at rotated headings',()=>{
 const world=new World(data,false),a=world.add('p',false,1500,1500,id),m=unitData(data,a),slot=m.weapons.findIndex(w=>w.id==='Common_DoubleVulcan_MS');
 for(const angle of [0,.7,Math.PI]){a.angle=angle;for(const barrel of [0,1]){a.shotBarrels={[slot]:barrel};const p=muzzlePosition(data,a,slot,0),h=transform(m.unit,{bone:'Head'},a.angle,actorLocalPose(m,a,0));const dx=p.x-a.x-h.x*TUNING.scale,dy=p.y-a.y-h.y*TUNING.scale;assert.ok(dx*Math.cos(angle)+dy*Math.sin(angle)>0);}}
});
