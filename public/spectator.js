import {deathTransitionState} from "./death-transition.js";
import { unitData } from "./catalog.js";
import { effectDuration } from "./effects.js";
export class Spectator {
  target = null;
  death = null;
  ready(data, me, time) {
    if (me.hp > 0) {
      this.target = null;
      this.death = null;
      return false;
    }
    if (this.death !== me.clipStart) {
      this.target = null;
      this.death = me.clipStart;
    }
    if(data.presentation?.deathTransition)return !!deathTransitionState(data,me,time)?.canSpectate;
    const effect =
      data.effects[unitData(data, me).unit.presentation.deathEffect];
    return (
      time - (me.explosionAt??(me.clipStart+(data.presentation.deathDelay||0))) >=
        (effect ? effectDuration(effect) : 0) +
        1
    );
  }
  view(data, me, actors, time, cycle = false) {
    if (!this.ready(data, me, time)) return me;
    const allies = actors.filter(
      (a) => a.id !== me.id && a.team === me.team && a.hp > 0,
    );
    let index = allies.findIndex((a) => a.id === this.target);
    if (index < 0) index = 0;
    else if (cycle && allies.length) index = (index + 1) % allies.length;
    const ally = allies[index];
    this.target = ally?.id || null;
    return ally ? { ...me, x: ally.x, y: ally.y } : me;
  }
}
