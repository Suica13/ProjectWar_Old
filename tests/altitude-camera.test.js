import test from 'node:test';import assert from 'node:assert/strict';import {altitudeZoomFactor,smoothAltitudeZoom,localCameraActor} from '../public/altitude-camera.js';
test('altitude widens ground view, preserves baseline and caps extreme heights',()=>{assert.equal(altitudeZoomFactor(1),1);assert.equal(altitudeZoomFactor(-20),1/.85);assert.ok(Math.abs(altitudeZoomFactor(30)-.811688)<.00001);assert.ok(altitudeZoomFactor(75)<altitudeZoomFactor(50));assert.equal(altitudeZoomFactor(9999),1/1.65);assert.equal(altitudeZoomFactor(NaN),1);});
test('ascent and landing ease without overshoot, independent of frame rate',()=>{const run=fps=>{let x=1;for(let i=0;i<fps;i++)x=smoothAltitudeZoom(x,30,1/fps);return x;};assert.ok(Math.abs(run(30)-run(120))<1e-10);const high=run(60),landing=smoothAltitudeZoom(high,1,1/60);assert.ok(landing>high&&landing<1);assert.equal(smoothAltitudeZoom(1,75,0),1);});

test('local actor cancels smoothed altitude zoom without changing authority or other actors',()=>{
 const actor={id:'self',hp:100,elevation:60},other={...actor,id:'other'};
 for(const factor of [1,.94,.8,altitudeZoomFactor(60),altitudeZoomFactor(-20)]){const view=localCameraActor(actor,'self',factor);assert.ok(Math.abs(view.heightScaleOverride*factor-1)<1e-12);assert.notEqual(view,actor);assert.equal(view.elevation,60);assert.equal(localCameraActor(other,'self',factor),other);}
 assert.equal(actor.heightScaleOverride,undefined);assert.equal(localCameraActor({...actor,hp:0},'self',.8).heightScaleOverride,undefined);
});
