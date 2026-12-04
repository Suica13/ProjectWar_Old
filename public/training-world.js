import {World,cleanInput} from './simulation.js';
import {unitData,UNIT_IDS} from './catalog.js';
import {mapBases} from './deployment-points.js';
import {deathTransitionState} from './death-transition.js';
import {effectDuration,eventEffects} from './effects.js';
import {circleHitsMap} from './battle-map.js';
export function trainingSpawnPoints(map,points){return [...mapBases(map).map(p=>({...p,label:`${p.owner===0?"A":"B"} \u961f \u57fa\u5730 ${p.number}`})),...points.map((p,i)=>({...p,label:`\u636e\u70b9 ${p.number??p.name??i+1}`}))];}
export class TrainingWorld extends World{
 constructor(data,playerId,loadout,name){
  super(data,false,data.battleMap);this.training=true;this.serial=0;this.playerId=playerId;
  this.match.phase='active';this.match.training=true;
  const a=this.add(playerId,false,null,null,loadout.unit);this.equip(a,loadout);a.name=name;a.team=0;a.elevation=0;
  a.angle=0;this.home={x:a.x,y:a.y};
  this.initialTargets=false;this.awaitDeployment(a);
 }
 finishMatch(){} // No intro or result sequence; first sortie is explicitly confirmed.
 deploy(id,loadout,spawnId){
  if(!super.deploy(id,loadout,spawnId))return false;
  const a=this.actors.get(id);Object.assign(a,{elevation:0,entryActive:false,entryStartedAt:null,entryAnimationStart:null,entryLandedAt:null,entryOffsetX:0,entryOffsetY:0,boosting:false,moving:false});
  if(id===this.playerId){this.home={x:a.x,y:a.y};if(!this.initialTargets){this.initialTargets=true;for(let n=0;n<3;n++)this.spawnEnemy(UNIT_IDS.includes('RGM_79')?'RGM_79':this.data.unit.id,false);}}
  return true;
 }
 spawnPoints(){return trainingSpawnPoints(this.map,this.points);}
 position(spawnId){
  const a=this.spawnPoints().find(p=>p.id===spawnId)||this.actors.get(this.playerId)||this.home;
  const occupied=(x,y)=>{
   for(const actor of this.actors.values())if((actor.x-x)**2+(actor.y-y)**2<=10000)return true;
   return false;
  };
  for(let n=0;n<240;n++){const angle=(n%24)*Math.PI/12,dist=(spawnId?0:280)+Math.floor(n/24)*90,x=a.x+Math.cos(angle)*dist,y=a.y+Math.sin(angle)*dist;
   if(x>50&&y>50&&x<this.width-50&&y<this.height-50&&!circleHitsMap(this.map,x,y,42)&&!occupied(x,y))return{x,y};}
  return{x:this.home.x,y:this.home.y+160};
 }
 replace(id,loadout){
  const old=this.actors.get(id);if(!old)return;
  const {x,y,angle,team,name}=old,active=!!old.trainingActive;
  this.retainProjectiles(p=>p.owner!==id);
  this.equip(old,loadout);Object.assign(old,{x,y,spawnX:x,spawnY:y,angle,team,name,elevation:0,entryActive:false,entryStartedAt:null,entryLandedAt:null,trainingActive:active,bot:id!==this.playerId&&active});
  return old;
 }
 applyConfiguration(){
  this.clearProjectiles();this.events=[];
  for(const a of [...this.actors.values()]){this.replace(a.id,{unit:a.unitId,kit:a.kit});a.input=cleanInput({slot:a.slot,aim:a.angle});a.lock=null;a.aiPath=[];a.aiPathAt=0;}
 }
 switchPlayer(unit,kit){return this.replace(this.playerId,{unit,kit});}
 spawnEnemy(unit,active=false,spawnId=null){
  if(!UNIT_IDS.includes(unit))throw Error('Unknown training unit');
  if(this.actors.size>=31)return null;
  const p=this.position(spawnId),id='training-enemy-'+(++this.serial),a=this.add(id,active,p.x,p.y,unit);
  const groups=unitData(this.data,unit).unit.aiWeaponKits;const kit=groups?.length?groups[Math.floor(Math.random()*groups.length)]:undefined;this.equip(a,{unit,kit});Object.assign(a,{team:1,name:unitData(this.data,unit).unit.name+' '+this.serial,trainingActive:active,bot:active,elevation:0,angle:Math.PI});
  a.input=cleanInput({slot:a.slot,aim:a.angle});
  return a;
 }
 setActive(id,active){const a=this.actors.get(id);if(!a||id===this.playerId)return;a.trainingActive=!!active;a.bot=!!active;a.input=cleanInput({slot:a.slot,aim:a.angle});a.lock=null;a.vx=a.vy=a.moveVX=a.moveVY=0;a.attack=null;a.secondaryRemaining=0;a.primaryRemaining=0;a.firePressPending=false;}
 removeEnemy(id){
  if(id===this.playerId||!this.actors.delete(id))return false;
  this.retainProjectiles(p=>p.owner!==id);
  return true;
 }
 setAllActive(active){for(const a of this.actors.values())this.setActive(a.id,active);}
 deathFinished(a){
  if(!a.exploded)return false;
  const event={type:'destroy',unitId:a.unitId,elevation:a.elevation,immediate:true};
  const duration=Math.max(0,...eventEffects(this.data,event).map(id=>this.data.effects[id]?effectDuration(this.data.effects[id]):0));
  return this.time>=a.explosionAt+duration&&(a.id!==this.playerId||deathTransitionState(this.data,a,this.time)?.finished!==false);
 }
 step(dt){
  this.match.remaining=600;
  // Prevent the regular bot respawn path while death effects finish.
  for(const a of this.actors.values())if(a.hp<=0&&a.deathPending)a.dead=Math.max(a.dead,1);
  super.step(dt);
  for(const a of this.actors.values())if(a.hp<=0&&a.deathPending){
   a.unitReadyAt={};
   if(this.deathFinished(a)){
    if(a.id===this.playerId)a.dead=0;
    else this.actors.delete(a.id);
   }
  }
 }

}
