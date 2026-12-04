import {TrainingWorld} from './training-world.js';
import {interestSnapshot,validView} from './interest.js';
import {restoreWorkerState} from './worker-state.js';
import {stateDelta} from './state-stream.js';
import {World,TUNING,wireActorKey} from './simulation.js';
import {muzzlePosition} from './skeleton.js';
let world,manual=false,paused=false,inFlight=false,last=0,debt=0,timer,lastPublish=0;
let previous,view=null,playerId=null;
let ticks=0,stepMs=0,maxStepMs=0,publishMs=0,publishes=0;
function trainingRecovery(){
 return world.training?{home:world.home,initialTargets:world.initialTargets}:undefined;
}
function publish(force=false){
 if(!world||inFlight&&!force)return;
 const start=performance.now();
 const state=interestSnapshot(world.snapshot({borrowed:true,forWorkerDelta:!!previous}),view,playerId);
 const delta=previous?stateDelta(previous,state,null,wireActorKey):null;
 postMessage({type:'state',...(delta?{delta}:{state}),wallTime:Date.now(),serial:world.serial,trainingRecovery:trainingRecovery(),metrics:{ticks,stepMs,maxStepMs,publishMs,publishes,sampleTime:performance.now()}});
 previous=delta?restoreWorkerState(previous,structuredClone(delta)):structuredClone(state);publishMs+=performance.now()-start;publishes++;
 inFlight=true;lastPublish=performance.now();
}
function failure(error){
 clearTimeout(timer);paused=true;
 const recovery=world?{state:world.snapshot({local:true}),serial:world.serial,aiSeed:world.aiSeed,trainingRecovery:trainingRecovery()}:{};
 postMessage({type:'failure',message:error.stack||error.message,...recovery});
}
function tick(){try{
 if(!world||manual)return;
 const now=performance.now();if(!paused){debt+=(now-last)/1000;let count=0;
 while(debt>=1/60&&count++<8){const start=performance.now();world.step(1/60);const elapsed=performance.now()-start;stepMs+=elapsed;maxStepMs=Math.max(maxStepMs,elapsed);ticks++;debt-=1/60;}
 if(now-lastPublish>=1000/60)publish();
 }last=now;timer=setTimeout(tick,paused?100:Math.max(0,(1/60-debt)*1000));
 }catch(error){failure(error);}
}
onmessage=({data:m})=>{try{
 if(m.type==='init'){
  clearTimeout(timer);manual=!!m.manual;
  if(m.initial.training){
   const pilot=m.initial.actors.find(a=>a.id===m.initial.playerId);
   world=new TrainingWorld(m.data,pilot.id,{unit:pilot.unitId,kit:pilot.kit},pilot.name);
   world.actorGrid.clear();
  }else world=new World(m.data,false,m.map);
  Object.assign(world,m.initial);world.actors=new Map(m.initial.actors.map(a=>[a.id,a]));
  world.muzzle=(a,s)=>muzzlePosition(world.data,a,s,world.time,TUNING.scale);
  for(const a of world.actors.values())if(world.hittable(a))world.actorGrid.insert(a);
  last=performance.now();publish();postMessage({type:'ready'});tick();return;
 }
 if(m.type==='ack'){inFlight=false;return;}
 if(m.type==='pause'){paused=m.value;last=performance.now();debt=0;return;}
 if(m.type==='input'){if(validView(m.value.view)){view=m.value.view;playerId=m.id;}world.input(m.id,m.value);return;}
 if(m.type==='deploy'||m.type==='selectDeployment'){const result=world[m.type](m.id,m.loadout,m.spawnId);publish(true);postMessage({type:'reply',request:m.request,result});return;}
 if(m.type==='training'&&world.training){
  const actions=['spawnEnemy','switchPlayer','setActive','setAllActive','removeEnemy'];
  if(!actions.includes(m.action))return;
  const result=world[m.action](...m.args);
  publish(true);
  postMessage({type:'reply',request:m.request,result:result!==false&&result!==null});
  return;
 }
 if(m.type==='step'&&manual){for(let i=0;i<(m.count||1);i++)world.step(m.dt||1/60);publish(true);postMessage({type:'reply',request:m.request,result:true});}
 }catch(error){failure(error);}};
