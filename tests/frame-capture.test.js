import test from 'node:test';
import assert from 'node:assert/strict';
import {FrameCapture} from '../public/frame-capture.js';

test('device capture counts actual frame intervals, long stalls and zoom changes',()=>{
 const c=new FrameCapture(100);
 c.start({map:'test'});
 for(const t of [0,10,20,30,40])assert.equal(c.sample(t,50,{onscreenActors:30},.5,2,464,215,1+t/1000),null);
 const r=c.sample(100,49,{onscreenActors:29,gpuMs:8,gpuSampleTime:99},.45,2,464,215,1.08);
 assert.equal(r.status,'completed');assert.equal(r.fps,50);assert.equal(r.frames,5);
 assert.ok(Math.abs(r.simulationSpeed-.8)<1e-8);assert.equal(r.gpuMeanMs,8);assert.equal(r.renderMeanMs,2);assert.equal(r.p95FrameMs,60);assert.equal(r.intervalsOver40ms,1);
 assert.deepEqual(r.units,[49,50]);assert.deepEqual(r.visible,[29,30]);assert.deepEqual(r.zoom,[.45,.5]);
 assert.equal(c.finish('stopped'),null);
});
test('backgrounding marks a partial capture and a new run clears its samples',()=>{
 const c=new FrameCapture();c.start({});c.sample(200,20,null,.5);c.sample(225,20,null,.5);
 assert.equal(c.finish('backgrounded').elapsedMs,25);
 c.start({});const r=c.finish('battle-reset');assert.equal(r.fps,null);assert.equal(r.frames,0);assert.equal(r.visible,null);
});
