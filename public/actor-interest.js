import {validView} from './interest.js';
// A remote contact still participates in tactical maps, ranking and spectating.
// Keep canonical order and coordinates so a camera jump can request detail immediately.
function contact(actor) {
 const {id,unitId,name,team,x,y,elevation,hp,score,kills,deaths,assists,opticalCloaked,lock} = actor;
 return {id,unitId,name,team,x,y,elevation,hp,score,kills,deaths,assists,opticalCloaked,lock,contactOnly:true};
}

// Retain up to 200 ms of remote movement for the strategic map. Health,
// ownership, scoring, cloaking and teleports are visible immediately.
export class StrategicContacts {
 constructor(){this.rows=new Map();}
 prune(byId){for(const id of this.rows.keys())if(!byId.has(id))this.rows.delete(id);}
 sample(a,time){
  const previous=this.rows.get(a.id);
  if(previous&&time>=previous.time&&time-previous.time<.2){
   const row=previous.row;
   if(row.unitId===a.unitId&&row.name===a.name&&row.team===a.team&&row.hp===a.hp&&row.score===a.score&&
      row.kills===a.kills&&row.deaths===a.deaths&&row.assists===a.assists&&row.opticalCloaked===a.opticalCloaked&&
      row.lock===a.lock&&Math.abs(row.x-a.x)<512&&Math.abs(row.y-a.y)<512)return row;
  }
  const row=contact(a);this.rows.set(a.id,{row,time});return row;
 }
}

// Builds shared representations once per immutable broadcast. Never reduce the
// authoritative World, the local predictor's player, or an unpositioned camera.
export function createActorInterest(snapshot,strategic) {
 const byId = new Map(snapshot.actors.map(actor => [actor.id,actor]));
 const contacts = new WeakMap(),sampled=new WeakMap();
 strategic?.prune(byId);
 return (visible,view,playerId,lowRate=false) => {
  if (!validView(view) || snapshot.match?.ended) return visible;
  const player = byId.get(playerId);
  if (!player) return visible;
  const owners = new Set(visible.projectiles.map(p => p.owner));
  const halfWidth = view.width / 2 + 1536, halfHeight = view.height / 2 + 1536;
  let actors;
  for (let i=0;i<snapshot.actors.length;i++) {
   const a=snapshot.actors[i];
   const anchorX=a.x+(a.entryOffsetX||0),anchorY=a.y+(a.entryOffsetY||0)-(a.elevation||0);
   if (a.id===playerId || a.id===player.lock || a.lock===playerId || owners.has(a.id) ||
       Math.abs(anchorX-view.x)<=halfWidth && Math.abs(anchorY-view.y)<=halfHeight ||
       Math.abs(a.x-player.x)<=1600 && Math.abs(a.y-player.y)<=1600) continue;
   actors ??= snapshot.actors.slice();
   const useSample=lowRate&&strategic,cache=useSample?sampled:contacts;
   let row=cache.get(a);
   if(!row){row=useSample?strategic.sample(a,snapshot.time):contact(a);cache.set(a,row);}
   actors[i]=row;
  }
  return actors ? {...visible,actors} : visible;
 };
}

export function presentationSnapshot(state) {
 return state.actors.some(a=>a.contactOnly) ? {...state,actors:state.actors.filter(a=>!a.contactOnly)} : state;
}
