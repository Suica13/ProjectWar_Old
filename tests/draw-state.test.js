import test from 'node:test';import assert from 'node:assert/strict';
import {DrawStateStack,createDrawState} from '../public/draw-state.js';
import {BattleGL} from '../public/battle-gl.js';
test('nested draw state restores matrix, material, text and clipping-independent state',()=>{
 const stack=new DrawStateStack(),initial=createDrawState(),gradient={stops:[[0,'white']]};
 stack.save();Object.assign(stack.state,{globalAlpha:.4,fillStyle:gradient,dash:[2,3],filter:'hue-rotate(40deg)',silhouette:1,font:'20px serif',shadowBlur:4});stack.state.m[4]=35;
 const expected={...stack.state,m:[...stack.state.m]};stack.save();stack.state.m[4]=90;stack.state.fillStyle='red';stack.state.dash=[7];stack.restore();assert.deepEqual(stack.state,expected);assert.equal(stack.state.fillStyle,gradient);stack.restore();assert.deepEqual(stack.state,initial);stack.restore();assert.deepEqual(stack.state,initial);
});
test('state storage is bounded after warmup and reset clears abandoned nesting',()=>{
 const stack=new DrawStateStack(),seen=new Set();for(let frame=0;frame<100;frame++){
  stack.reset();for(let i=0;i<8;i++){seen.add(stack.state);seen.add(stack.state.m);stack.save();stack.state.globalAlpha=.3;stack.state.m[0]=9;}
  for(let i=0;i<8;i++)stack.restore();assert.deepEqual(stack.state,createDrawState());
 }assert.ok(seen.size<=18);stack.save();stack.save();stack.state.globalAlpha=0;stack.reset();assert.deepEqual(stack.state,createDrawState());assert.equal(stack.stack.length,0);
});
test('in-place transform accepts DOMMatrix-style input and preserves saved transforms',()=>{
 const states=new DrawStateStack(),ctx={get state(){return states.state}},matrix=states.state.m;
 BattleGL.prototype.setTransform.call(ctx,2,0,0,3,11,17);assert.equal(states.state.m,matrix);states.save();BattleGL.prototype.setTransform.call(ctx,{a:4,b:1,c:2,d:5,e:9,f:10});states.restore();assert.deepEqual(states.state.m,[2,0,0,3,11,17]);
});
