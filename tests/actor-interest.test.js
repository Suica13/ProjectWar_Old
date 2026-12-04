import assert from 'node:assert/strict';
import test from 'node:test';
import {createActorInterest,presentationSnapshot,StrategicContacts} from '../public/actor-interest.js';
import {createActorViewEncoder,flightDelta,restoreFlightState} from '../public/state-stream.js';

const player={id:'self',team:0,x:0,y:0,hp:200,kit:'a',lock:'locked'};
const enemy=id=>({...player,id,lock:null,x:12000,kit:'b',attack:{slot:2},team:1});
const state=time=>({time,match:{ended:false},actors:[player,enemy('locked'),enemy('gunner'),enemy('distant'),{...enemy('warning'),lock:'self'}],projectiles:[],points:[],events:[]});
const camera=x=>({x,y:0,width:2000,height:1200});

test('camera protects self, locks, projectile owner and nearby actors while retaining radar information',()=>{
 const s=state(1),views=createActorInterest(s),shots={...s,projectiles:[{owner:'gunner'}]};
 assert.equal(views(shots,null,'self'),shots);
 assert.equal(views(shots,camera(0),'unknown'),shots);
 const v=views(shots,camera(0),'self');
 assert.deepEqual(v.actors.map(a=>a.id),s.actors.map(a=>a.id));
 for(const i of [0,1,2,4])assert.equal(v.actors[i],s.actors[i]);
 assert.equal(v.actors[3].contactOnly,true);assert.equal(v.actors[3].x,12000);
 assert.equal(v.actors[3].attack,undefined);
 assert.deepEqual(presentationSnapshot(v).actors.map(a=>a.id),['self','locked','gunner','warning']);
 assert.equal(views(shots,camera(12000),'self'),shots);
 assert.equal(s.actors[3].kit,'b');
 const end=state(4);end.match.ended=true;assert.equal(createActorInterest(end)(end,camera(0),'self'),end);
});

test('per-peer delta transitions restore exactly after crossing, skipping a tick, or changing kit',()=>{
 const a=state(1),b=state(1.05),c=state(1.1);
 c.actors[3]={...c.actors[3],kit:'new',turretAngles:{left:.2}};
 c.actors.splice(2,1);c.actors.push(enemy('new-unit'));
 c.events.push({id:2,t:1.1,type:'shot'});c.points=[{x:10}];
 const make=(s,x)=>createActorInterest(s)(s,camera(x),'self');
 const encode=createActorViewEncoder(c);
 for(const before of [make(a,0),make(b,12000),make(a,12000),make(b,0)]){
  for(const next of [make(c,0),make(c,12000),c]){
   const delta=JSON.parse(encode(before,next));
   assert.deepEqual(delta,JSON.parse(JSON.stringify(flightDelta(before,next))));
   assert.deepEqual(JSON.parse(JSON.stringify(restoreFlightState(before,delta))),JSON.parse(JSON.stringify(next)));
  }
 }
});

test('low-rate contact movement always promotes the current full actor and updates strategic changes immediately',()=>{
 const tracker=new StrategicContacts();
 const read=(t,x,viewX=0,hp=200,lowRate=true)=>{
  const s=state(t);s.actors[3]={...s.actors[3],x,hp};
  return createActorInterest(s,tracker)(s,camera(viewX),'self',lowRate).actors[3];
 };
 assert.equal(read(1,12000).x,12000);
 assert.equal(read(1.05,12004).x,12000);
 assert.equal(read(1.1,12008,0,200,false).x,12008);
 assert.equal(read(1.11,12010,12000).kit,'b');
 assert.equal(read(1.12,12012,0,180).x,12012);
 assert.equal(read(1.35,12030,0,180).x,12030);
 assert.equal(read(1.36,14000,0,180).x,14000);
 const empty=state(2);empty.actors=[];createActorInterest(empty,tracker);
 assert.equal(tracker.rows.size,0);
});
