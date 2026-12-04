// A local presentation consumer owns these mutable actor records. Network history
// continues using immutable restoreState; do not use this for interpolation history.
export function restoreWorkerState(before,delta){
 const [fields,removed]=delta.fields,state={...before,...fields};for(const key of removed)delete state[key];
 // With no additions, removals or reorderings, both sides already use the
 // same roster order. Keep its identities and avoid rebuilding an ID map.
 const prior=before.actors,rows=delta.actors;
 let ordered=prior.length===rows.length;
 if(ordered)for(let i=0;i<rows.length;i++)if(prior[i].id!==rows[i][0]){ordered=false;break;}
 const byId=ordered?null:new Map(prior.map(actor=>[actor.id,actor]));
 state.actors=ordered?prior:new Array(rows.length);
 for(let i=0;i<rows.length;i++){
  const [id,set,remove]=rows[i],actor=ordered?prior[i]:byId.get(id)||{};
  Object.assign(actor,set);
  for(const key of remove)delete actor[key];
  if(!ordered)state.actors[i]=actor;
 }
 if('firstEvent' in delta)state.events=delta.firstEvent==null?[]:[...(before.events||[]).filter(e=>e.id>=delta.firstEvent),...delta.addedEvents];else delete state.events;
 return state;
}
