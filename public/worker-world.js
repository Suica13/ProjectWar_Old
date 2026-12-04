import {trainingSpawnPoints} from './training-world.js';
import {restoreWorkerState} from './worker-state.js';
// Offline combat runs independently of the presentation thread. The editor keeps
// a synchronous World; file/data URL clients retain that supported fallback too.
export function threadedWorld(world){
 if(typeof Worker==='undefined'||!/^https?:/.test(import.meta.url)||new URL(location.href).searchParams.get('simulation')==='main')return world;
 try{return new WorkerWorld(world);}catch(error){console.warn('Simulation worker unavailable',error);return world;}
}
export function workerData(world){
 if(world.training)return {...world.data,battleMap:world.map};
 const ids=new Set([world.data.unit.id]);for(const a of world.actors.values()){ids.add(a.unitId);for(const choice of a.deploymentRoster||[])ids.add(choice.unit);}
 const roster={};for(const id of ids)if(world.data.roster?.[id])roster[id]=world.data.roster[id];
 return {...world.data,roster,battleMap:world.map};
}
const inputEdges=['vehicleKeyboard','x','y','slot','fire','scoped','boost','boostSystem','guard','reload','secondary','cycleSecondary','transform','skill','system','flight','lock'];
export class WorkerWorld {
 constructor(world){
  this.remote=true;this.fallback=world;this.latest=world.snapshot({local:true,borrowed:true});this.received=performance.now();this.pending=new Map();this.sequence=0;this.metrics={};this.closed=false;
  const initial={actors:[...world.actors.values()],match:world.match,points:world.points,time:world.time,serial:world.serial,aiSeed:world.aiSeed,events:world.events,killFeed:world.killFeed,projectiles:world.projectiles};
  this.worker=new Worker(new URL('./simulation-worker.js',import.meta.url),{type:'module'});
  this.worker.onmessage=({data:m})=>{
   if(m.trainingRecovery)Object.assign(this.fallback,m.trainingRecovery);
   if(m.type==='state'){this.latest=m.delta?restoreWorkerState(this.latest,m.delta):m.state;this.wallTime=m.wallTime;this.received=performance.now();this.serial=m.serial;this.metrics=m.metrics;this.needsAck=true;}
   else if(m.type==='reply'){this.pending.get(m.request)?.(m.result);this.pending.delete(m.request);}
   else if(m.type==='failure'){if(m.state)this.latest=m.state;if(m.serial!=null)this.serial=m.serial;if(m.aiSeed!=null)this.fallback.aiSeed=m.aiSeed;this.fail(m.message);}
  };
  this.worker.onerror=e=>{e.preventDefault();this.fail(e.message);};
  if(world.training)Object.assign(initial,{training:true,playerId:world.playerId,home:world.home,initialTargets:world.initialTargets});
  this.worker.postMessage({type:'init',data:workerData(world),map:world.map,initial});
  this.visibility=()=>this.worker?.postMessage({type:'pause',value:document.hidden});document.addEventListener('visibilitychange',this.visibility);
 }
 get training(){return this.fallback.training;}
 get data(){return this.fallback.data;}
 get playerId(){return this.fallback.playerId;}
 get actors(){
  if(!this.remote)return this.fallback.actors;
  if(this.actorList!==this.latest.actors){
   this.actorList=this.latest.actors;
   this.actorMap=new Map(this.actorList.map(a=>[a.id,a]));
  }
  return this.actorMap;
 }
 spawnPoints(){return trainingSpawnPoints(this.fallback.map,this.remote?this.latest.points:this.fallback.points);}
 trainingCommand(action,...args){
  if(!this.remote)return this.fallback[action](...args);
  return new Promise(resolve=>{
   const request=++this.sequence;this.pending.set(request,resolve);
   this.worker.postMessage({type:'training',action,args,request});
  });
 }
 spawnEnemy(...args){return this.trainingCommand('spawnEnemy',...args);}
 switchPlayer(...args){return this.trainingCommand('switchPlayer',...args);}
 setActive(...args){return this.trainingCommand('setActive',...args);}
 setAllActive(...args){return this.trainingCommand('setAllActive',...args);}
 removeEnemy(...args){return this.trainingCommand('removeEnemy',...args);}
 get match(){return this.remote?this.latest.match:this.fallback.match;}
 input(id,value){if(!this.remote)return this.fallback.input(id,value);const now=performance.now(),old=this.lastInput;
  // Coalesce high-refresh aim/view samples, but never drop a button press/release.
  if(old&&id===this.lastInputId&&now-this.lastInputAt<1000/60&&old.artillery?.nonce===value.artillery?.nonce&&inputEdges.every(key=>old[key]===value[key]))return;
  this.lastInput=value;this.lastInputAt=now;this.lastInputId=id;this.worker.postMessage({type:'input',id,value});
 }

 step(dt){if(!this.remote)this.fallback.step(dt);}
 snapshot(){if(!this.remote)return this.fallback.snapshot({local:true,borrowed:true});if(this.needsAck){this.needsAck=false;this.worker.postMessage({type:'ack'});}return this.latest;}
 command(type,id,loadout,spawnId){if(!this.remote)return this.fallback[type](id,loadout,spawnId);return new Promise(resolve=>{const request=++this.sequence;this.pending.set(request,resolve);this.worker.postMessage({type,id,loadout,spawnId,request});});}
 deploy(...args){return this.command('deploy',...args);}
 selectDeployment(...args){return this.command('selectDeployment',...args);}
 fail(message){if(!this.remote||this.closed)return;console.error('Simulation worker fallback:',message);
  const w=this.fallback,s=this.latest;w.time=s.time;w.match=s.match;w.points=s.points;w.events=s.events;w.killFeed=s.killFeed;w.projectiles=s.projectiles;
  const live=new Set(s.actors.map(a=>a.id));for(const id of w.actors.keys())if(!live.has(id))w.actors.delete(id);
  for(const a of s.actors){const before=w.actors.get(a.id)||w.add(a.id,a.bot,a.x,a.y,a.unitId);for(const key in before)if(/^ai[A-Z]/.test(key))delete before[key];Object.assign(before,a);w.actors.set(a.id,before);}
  w.serial=this.serial??w.serial;
  const hp=new Map(s.buildings.map(b=>[b.id,b.hp]));for(const b of w.map?.obstacles||[])if(hp.has(b.id))b.hp=hp.get(b.id);
  w.actorGrid.clear();for(const a of w.actors.values())if(w.hittable(a))w.actorGrid.insert(a);
  this.remote=false;this.disposeWorker();
 }
 disposeWorker(){this.worker?.terminate();this.worker=null;document.removeEventListener('visibilitychange',this.visibility);for(const resolve of this.pending.values())resolve(false);this.pending.clear();}
 terminate(){this.closed=true;this.disposeWorker();}
}
