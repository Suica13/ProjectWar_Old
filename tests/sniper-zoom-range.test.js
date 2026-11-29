import test from 'node:test';import assert from 'node:assert/strict';import {MIN_ZOOM,boundedViewAim} from '../public/combat-view.js';import {scopePanTarget} from '../public/sniper-scope.js';
test('scope reaches identical world-space edges at nearest and furthest zoom, cursor stays under pointer',()=>{
 for(const extra of [0,45.7142857143,100])for(const [x,y] of [[960,440],[-960,-640],[400,-200]]){
 const expected={x:x/MIN_ZOOM*(1+extra/100)/.68,y:y/MIN_ZOOM*(1+extra/100)/.68};
 for(const zoom of [MIN_ZOOM,.5,.8,1.25]){const old={x:123,y:-321},offset=boundedViewAim(x/zoom+old.x,y/zoom+old.y,old),pan=scopePanTarget(offset,old,zoom,extra),aim=boundedViewAim(x/zoom+pan.x,y/zoom+pan.y,pan);assert.ok(Math.abs(aim.x-expected.x)<1e-7);assert.ok(Math.abs(aim.y-expected.y)<1e-7);assert.ok(Math.abs((aim.x-pan.x)*zoom-x)<1e-7);assert.ok(Math.abs((aim.y-pan.y)*zoom-y)<1e-7);}
 }
});
