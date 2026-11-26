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
