// A local presentation consumer owns these mutable actor records. Network history
// continues using immutable restoreState; do not use this for interpolation history.
export function restoreWorkerState(before,delta){
 const [fields,removed]=delta.fields,state={...before,...fields};for(const key of removed)delete state[key];
 const actors=new Map(before.actors.map(a=>[a.id,a]));state.actors=delta.actors.map(([id,set,remove])=>{const a=actors.get(id)||{};Object.assign(a,set);for(const key of remove)delete a[key];return a;});
 if('firstEvent' in delta)state.events=delta.firstEvent==null?[]:[...(before.events||[]).filter(e=>e.id>=delta.firstEvent),...delta.addedEvents];else delete state.events;
 return state;
}
