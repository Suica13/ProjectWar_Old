import test from 'node:test';import assert from 'node:assert/strict';
import {beamSegments,drawBeamRibbon,MeleeTrails} from '../public/melee-trails.js';
test('double-ended blade keeps a handle gap and shortens both extended tips by five percent',()=>{
 const [a,b]=beamSegments([[0,-100],[0,100]],true);assert.ok(Math.abs(a[0][1]+104.05)<1e-9);assert.ok(Math.abs(b[0][1]-104.05)<1e-9);assert.ok(Math.abs(a[1][1]+10)<1e-9&&Math.abs(b[1][1]-10)<1e-9);
 assert.ok(Math.abs(beamSegments([[0,-100],[0,0]])[0][0][1]+104.5)<1e-9);
});
test('axial thrust draws nonzero-width color and white layers and expires quickly',()=>{
 const points=[0,.05,.1].map(t=>({t,ends:[{x:t*500,y:0},{x:t*500+100,y:0}]}));
 const paths=[],alphas=[];let path=[];const ctx={save(){},restore(){},createLinearGradient(){return {addColorStop(){}};},beginPath(){path=[];},moveTo(x,y){path.push([x,y]);},lineTo(x,y){path.push([x,y]);},quadraticCurveTo(cx,cy,x,y){path.push([cx,cy],[x,y]);},closePath(){},fill(){paths.push(path);alphas.push(this.globalAlpha);}};
 drawBeamRibbon(ctx,points,'rgb(255,90,180)',.1);const passes=paths.length;assert.ok(passes>=5);assert.ok(paths.every(p=>Math.max(...p.map(v=>v[1]))-Math.min(...p.map(v=>v[1]))>0));
 drawBeamRibbon(ctx,points,'rgb(255,90,180)',.21);assert.ok(alphas.slice(passes).every(a=>a===0));
});

test('ending melee clears stored trails before rendering the Idle transition',()=>{
 const trails=new MeleeTrails();trails.actors.set('p',{tracks:new Map([['blade',{points:[1,2,3]}]])});
 trails.draw(null,null,null,{id:'p',hp:100,attack:null,lastMeleeEnd:1},1.01);
 assert.equal(trails.actors.size,0);
});
