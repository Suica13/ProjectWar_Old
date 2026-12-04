import test from 'node:test';
import assert from 'node:assert/strict';
import {World,TUNING} from '../public/simulation.js';

function reference(actors,width,height){
 const diameter=2*TUNING.radius;
 for(let pass=0;pass<4;pass++){
  let hit=false;
  for(let i=0;i<actors.length;i++)for(let j=i+1;j<actors.length;j++){
   const a=actors[i],b=actors[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
   if(d>=diameter)continue;
   hit=true;
   const nx=d?dx/d:1,ny=d?dy/d:0,push=(diameter-d)/2;
   a.x=Math.max(50,Math.min(width-50,a.x-nx*push));
   a.y=Math.max(50,Math.min(height-50,a.y-ny*push));
   b.x=Math.max(50,Math.min(width-50,b.x+nx*push));
   b.y=Math.max(50,Math.min(height-50,b.y+ny*push));
  }
  if(!hit)break;
 }
}
test('ordered separation preserves clustered, coincident and boundary contacts as the roster changes',()=>{
 const world={width:2048,height:1024};let seed=123;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(const count of [0,1,20,50,100,37,2]){
  const actors=Array.from({length:count},(_,i)=>({x:i%5?50+random()*400:50,y:i%5?50+random()*200:50}));
  const expected=structuredClone(actors);
  for(let step=0;step<5;step++){
   reference(expected,world.width,world.height);
   World.prototype.separateActors.call(world,actors);
   assert.deepEqual(actors,expected);
  }
 }
});
