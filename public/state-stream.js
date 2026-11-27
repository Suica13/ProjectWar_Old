// Nested values are replaced atomically. Keep independent wire snapshots because
// World mutates arrays and nested actor fields between simulation steps.
function changes(before, after) {
  const set = {}, remove = [];
  for (const key of Object.keys(after)) {
    const value = after[key], old = before[key];
    if (value === old) continue;
    if (value && typeof value === "object" && JSON.stringify(value) === JSON.stringify(old)) continue;
    set[key] = value;
  }
  for (const key of Object.keys(before)) if (!(key in after)) remove.push(key);
  return [set, remove];
}
export function stateDelta(before, after) {
  const { actors: prior, events: oldEvents, ...oldFields } = before;
  const { actors, events, ...fields } = after;
  const byId = new Map(prior.map(actor => [actor.id, actor]));
  return {
    fields: changes(oldFields, fields),
    // World appends immutable events with increasing IDs and expires a prefix.
    ...(events && { firstEvent: events[0]?.id ?? null,
      addedEvents: events.filter(event => event.id > (oldEvents?.at(-1)?.id ?? -1)) }),
    actors: actors.map(actor => [actor.id, ...changes(byId.get(actor.id) || {}, actor)]),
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
export function flightDelta(before, after) {
  const { projectiles: prior, ...left } = before;
  const { projectiles: current, ...right } = after;
  const delta = stateDelta(left, right);
  const remaining = new Map(prior.map(p => [p.id,p]));
  const born = [], corrected = [];
  const dt = after.time - before.time;
  for (const p of current) {
    const old = remaining.get(p.id);
    if (!old) { born.push(p); continue; }
    remaining.delete(p.id);
    const projected = advanceFlight(old, dt);
    if (p.target || p.groundTarget || p.hp !== old.hp || p.angle !== old.angle ||
        Math.abs(projected.x-p.x) > .001 || Math.abs(projected.y-p.y) > .001 ||
        Math.abs(projected.life-p.life) > .00001) corrected.push(p);
  }
  delta.flight = { born, corrected, removed:[...remaining.keys()] };
  return delta;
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
  return next;
}
