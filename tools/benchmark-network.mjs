import fs from 'node:fs';import {performance} from 'node:perf_hooks';import {flightDelta} from '../public/state-stream.js';import {interestSnapshot} from '../public/interest.js';import {benchmarkWorld,stats} from './battle-fixture.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json','utf8')),world=benchmarkWorld(data,true,false),base=structuredClone(world.snapshot()),views=base.actors.map(a=>({x:a.x,y:a.y,width:3800,height:2200}));
base.events=[];base.projectiles=Array.from({length:1000},(_,i)=>({id:i+1,owner:base.actors[i%100].id,unitId:'RGM_79_G',slot:1,x:100+(i%40)*450,y:100+Math.floor(i/40)*900,angle:.5,speed:500,life:10,target:i%3===0?'bench-2':null}));
const rows=[];for(const interested of [false,true]){
 let prior=views.map((v,i)=>interested?interestSnapshot(base,v,'bench-'+i):base),total=0,visible=0;const times=[];
 for(let tick=1;tick<=12;tick++){
  const next=structuredClone(base);next.time=base.time+tick*.05;next.actors.forEach((a,i)=>{a.x+=tick*3;a.aimX=200+tick;});next.projectiles.forEach(p=>{p.x+=tick*20;p.life-=tick*.05;});
  const cache=interested?new WeakMap():undefined,start=performance.now();let bytes=0;
  const fullWire=interested?null:JSON.stringify(flightDelta(prior[0],next));
  prior=views.map((v,i)=>{const current=interested?interestSnapshot(next,v,'bench-'+i):next;bytes+=Buffer.byteLength((fullWire||JSON.stringify(flightDelta(prior[i],current,cache))));visible+=current.projectiles.length;return current;});
  if(tick>2){times.push(performance.now()-start);total+=bytes;}
 }
 rows.push({mode:interested?'projectile-interest-and-shared-actor-patch':'full-view-shared-patch',clients:100,projectiles:1000,encode:stats(times),bytesPerBroadcast:Math.round(total/10),meanVisibleProjectiles:Math.round(visible/1200)});
}fs.mkdirSync('tmp/performance',{recursive:true});fs.writeFileSync('tmp/performance/network.json',JSON.stringify(rows,null,2));console.log(JSON.stringify(rows));
