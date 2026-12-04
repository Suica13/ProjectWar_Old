// Nested values are replaced atomically. Keep independent wire snapshots because
// World mutates arrays and nested actor fields between simulation steps.
// Wire records are arrays and plain objects. Compare without allocating JSON
// strings for every unchanged ammunition/timer/loadout field on every actor.
function sameValue(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object')return false;
 if(Array.isArray(a)){if(!Array.isArray(b)||a.length!==b.length)return false;for(let i=0;i<a.length;i++)if(!sameValue(a[i],b[i]))return false;return true;}
 if(Array.isArray(b))return false;
 if(Object.getPrototypeOf(a)!==Object.prototype||Object.getPrototypeOf(b)!==Object.prototype)return JSON.stringify(a)===JSON.stringify(b);
 let count=0;for(const key in a){if(!Object.hasOwn(b,key)||!sameValue(a[key],b[key]))return false;count++;}for(const key in b)count--;return count===0;
}
function changes(before, after, includeKey) {
  const set = {}, remove = [];
  for (const key of Object.keys(after)) {
    const value = after[key], old = before[key];
    if (value === old || (includeKey && !includeKey(key))) continue;
    if (value && typeof value === "object" && sameValue(value,old)) continue;
    set[key] = value;
  }
  for (const key of Object.keys(before)) if (!(key in after)) remove.push(key);
  return [set, remove];
}
export function stateDelta(before, after, actorCache, includeActorKey) {
  const { actors: prior, events: oldEvents, ...oldFields } = before;
  const { actors, events, ...fields } = after;
  let actorChanges=actorCache?.get(prior);
  if(!actorChanges){const byId=new Map(prior.map(actor=>[actor.id,actor]));actorChanges=actors.map(actor=>[actor.id,...changes(byId.get(actor.id)||{},actor,includeActorKey)]);actorCache?.set(prior,actorChanges);}
  return {
    fields: changes(oldFields, fields),
    // World appends immutable events with increasing IDs and expires a prefix.
    ...(events && { firstEvent: events[0]?.id ?? null,
      addedEvents: events.filter(event => event.id > (oldEvents?.at(-1)?.id ?? -1)) }),
    actors: actorChanges,
  };
}
function apply(before, set, remove) {
  const next = { ...before, ...set };
  for (const key of remove) delete next[key];
  return next;
}
export function restoreState(before, delta) {
  const byId = new Map(before.actors.map(actor => [actor.id, actor]));
  const state = apply(before, ...delta.fields);
  if ("firstEvent" in delta) {
    state.events = delta.firstEvent == null ? [] :
      [...(before.events || []).filter(event => event.id >= delta.firstEvent), ...delta.addedEvents];
  } else delete state.events;
  state.actors = delta.actors.map(([id, set, remove]) => apply(byId.get(id), set, remove));
  return state;
}

// Live projectiles retain creation order. Straight flight is deterministic
// between snapshots. The server still decides hits, expiration and guidance.
export function flightDelta(before, after,actorCache) {
  const {projectiles:prior,...left}=before, {projectiles:current,...right}=after;
  const delta=stateDelta(left,right,actorCache);
  delta.flight=projectileChanges(prior,current,after.time-before.time);
  return delta;
}

// One encoder per shared broadcast. Interest views share every field except projectiles.
// Distinct snapshot actor arrays identify the send frame each peer actually received.
export function createViewPatchEncoder(snapshot) {
  const {projectiles,...fields}=snapshot;
  const prefixes=new WeakMap();
  return (before,visibleProjectiles)=>{
    let prefix=prefixes.get(before.actors);
    if(prefix===undefined){
      const {projectiles:oldProjectiles,...oldFields}=before;
      const common=JSON.stringify(stateDelta(oldFields,fields));
      prefix=common.slice(0,-1)+',"flight":';
      prefixes.set(before.actors,prefix);
    }
    const flight=projectileChanges(before.projectiles,visibleProjectiles,snapshot.time-before.time);
    return prefix+JSON.stringify(flight)+'}';
  };
}

// Different cameras can see the same actor as full detail or as a contact.
// Cache the four possible transitions per actor pair, including deletions on exit.
export function createActorViewEncoder(snapshot) {
  const fieldPrefixes=new WeakMap(), previousActors=new WeakMap(), actorPatches=new WeakMap();
  const empty={};
  const {actors,projectiles,...fields}=snapshot;
  function patch(previous,current) {
    let values=actorPatches.get(current);
    if(!values){values=new WeakMap();actorPatches.set(current,values);}
    let text=values.get(previous);
    if(text===undefined){
      text=JSON.stringify([current.id,...changes(previous,current)]);
      values.set(previous,text);
    }
    return text;
  }
  return (before,current)=>{
    // A numeric tick alone does not identify a match or an acknowledged sample.
    let prefix=fieldPrefixes.get(before.match);
    if(prefix===undefined){
      const {actors:oldActors,projectiles:oldProjectiles,...oldFields}=before;
      const delta=stateDelta({...oldFields,actors:[]},{...fields,actors:[]});
      delete delta.actors;
      prefix=JSON.stringify(delta).slice(0,-1)+',"actors":[';
      fieldPrefixes.set(before.match,prefix);
    }
    let prior=previousActors.get(before.actors);
    if(!prior){prior=new Map(before.actors.map(a=>[a.id,a]));previousActors.set(before.actors,prior);}
    const rows=current.actors.map(a=>patch(prior.get(a.id)||empty,a));
    const flight=projectileChanges(before.projectiles,current.projectiles,snapshot.time-before.time);
    return prefix+rows.join(',')+'],"flight":'+JSON.stringify(flight)+'}';
  };
}

function projectileChanges(prior,current,dt) {
  const remaining = new Map(prior.map(p => [p.id,p]));
  const born = [], corrected = [];
  for (const p of current) {
    const old = remaining.get(p.id);
    if (!old) { born.push(p); continue; }
    remaining.delete(p.id);
    if (p.target || p.groundTarget || p.hp !== old.hp || p.angle !== old.angle ||
        Math.abs(old.x+Math.cos(old.angle)*old.speed*dt-p.x) > .001 ||
        Math.abs(old.y+Math.sin(old.angle)*old.speed*dt-p.y) > .001 ||
        Math.abs(old.life-dt-p.life) > .00001) corrected.push(p);
  }
  const flight = { born, corrected, removed:[...remaining.keys()] };
  // Re-entering an interest view can introduce an older projectile before survivors.
  if(born.length && born[0].id < (prior.at(-1)?.id ?? -Infinity))flight.order=current.map(p=>p.id);
  return flight;
}
function advanceFlight(p, dt) {
  return { ...p, x:p.x + Math.cos(p.angle)*p.speed*dt,
    y:p.y + Math.sin(p.angle)*p.speed*dt, life:p.life-dt };
}
export function restoreFlightState(before, delta) {
  const next = restoreState(before, delta);
  const {born, corrected, removed} = delta.flight;
  const gone = new Set(removed), updates = new Map(corrected.map(p => [p.id,p]));
  next.projectiles = before.projectiles.filter(p => !gone.has(p.id))
    .map(p => updates.get(p.id) || advanceFlight(p,next.time-before.time)).concat(born);
  if(delta.flight.order){const rank=new Map(delta.flight.order.map((id,i)=>[id,i]));next.projectiles.sort((a,b)=>rank.get(a.id)-rank.get(b.id));}
  return next;
}
