import test from 'node:test';import assert from 'node:assert/strict';import {airflowStrength,FlightAirflow} from '../public/flight-airflow.js';
test('airflow is atmospheric, speed driven, and absent on water, ground, deployment and death',()=>{
 const a={id:'a',hp:100,elevation:30,vx:275,vy:0};assert.equal(airflowStrength(a,'ground'),1);
 for(const extra of [{elevation:-15},{elevation:1},{vx:0},{hp:0},{entryActive:true}])assert.equal(airflowStrength({...a,...extra},'ground'),0);
 assert.equal(airflowStrength(a,'space'),0);assert.ok(airflowStrength({...a,vx:150},'ground')<1);
});
test('airflow draws at most fourteen cached stamps and fades after stopping',()=>{
 let allocations=0,draws=0;const gradient={addColorStop(){}};globalThis.document={createElement(){allocations++;return {getContext:()=>({createRadialGradient:()=>gradient,fillRect(){}})};}};
 const ctx={save(){},restore(){},translate(){},rotate(){},drawImage(){draws++;}},fx=new FlightAirflow(),a={id:'a',hp:100,x:0,y:0,elevation:30,vx:275};
 try{for(let i=0;i<60;i++){draws=0;fx.draw(ctx,a,i/60,'ground');assert.ok(draws<=14);}assert.equal(allocations,1);const peak=fx.alpha;
 for(let i=60;i<120;i++)fx.draw(ctx,{...a,vx:0},i/60,'ground');assert.ok(fx.alpha<peak*.03);
 fx.draw(ctx,a,2,'space');assert.equal(fx.alpha,0);
 }finally{delete globalThis.document;}
});
import {aboveClouds,cloudSilhouette,drawFlightClouds} from '../public/flight-airflow.js';
test('stationary cloud layer starts at 30; silhouettes apply only looking up in atmosphere',()=>{
 const ground={id:'ground',elevation:1},air={id:'air',elevation:30,hp:100,vx:0,vy:0};
 assert.equal(aboveClouds({...air,elevation:29.99}),false);assert.equal(aboveClouds(air),true);
 assert.equal(cloudSilhouette({},air,ground),true);assert.equal(cloudSilhouette({},ground,air),false);assert.equal(cloudSilhouette({},air,air),false);assert.equal(cloudSilhouette({environment:'space'},air,ground),false);
 globalThis.document={createElement:()=>({getContext:()=>({createRadialGradient:()=>({addColorStop(){}}),fillRect(){}})})};
 let draws=0;const ctx={save(){},restore(){},drawImage(){draws++;}};
 drawFlightClouds(ctx,air,0,'ground',{x:0,y:0,width:1280,height:720});assert.ok(draws>0&&draws<150);
 draws=0;drawFlightClouds(ctx,ground,0,'ground',{x:0,y:0,width:1280,height:720});assert.equal(draws,0);delete globalThis.document;
});
