import { resolveMapCollision } from "./battle-map.js";
import { World, wrap } from "./simulation.js";

// A monotonic render timeline: arrivals add samples, never restart interpolation.
export class SnapshotTimeline {
  samples = [];
  clock = null;
  lastNow = null;
  jitter = 0;
  delay = .07;
  reset() { this.jitter = 0; this.delay = .07; this.samples = []; this.clock = this.lastNow = null; }
  push(state, now) {
    const last = this.samples.at(-1);
    if (last && state.time < last.state.time) this.reset();
    if (this.samples.at(-1)?.state.time === state.time) return;
    if (last && state.time > last.state.time) {
      const variation = Math.abs((now - last.now) / 1000 - (state.time - last.state.time));
      this.jitter += (Math.min(.25, variation) - this.jitter) * .15;
      this.delay = Math.min(.20, .07 + 2 * this.jitter);
    }
    this.samples.push({ state, now });
    if (this.samples.length > 40) this.samples.shift();
  }
  sample(now) {
    const latest = this.samples.at(-1);
    if (!latest) return null;
    const target = latest.state.time + Math.min(.1, Math.max(0, (now-latest.now)/1000)) - this.delay;
    if (this.clock === null || target - this.clock > .4) this.clock = target;
    else {
      const dt = Math.max(0, Math.min(.1, (now-this.lastNow)/1000));
      this.clock += dt * Math.max(.8, Math.min(1.2, 1 + (target-this.clock)*4));
      this.clock = Math.min(this.clock, latest.state.time + .05);
    }
    this.lastNow = now;
    const time = this.clock;
    let left = this.samples[0].state, right = left;
    for (const entry of this.samples) {
      if (entry.state.time <= time) left = entry.state;
      right = entry.state;
      if (right.time >= time) break;
    }
    const fraction = Math.max(0, Math.min(1, (time-left.time)/Math.max(.00001,right.time-left.time)));
    const old = new Map(left.actors.map(a=>[a.id,a]));
    const actors = right.actors.map(a=>{
      const b=old.get(a.id);
      if (!b || a.hp<=0 || b.hp<=0 || a.unitId!==b.unitId || Math.hypot(a.x-b.x,a.y-b.y)>300) return {...a};
      if (right.time===left.time) {
        const age=a.stun?0:Math.max(0,Math.min(.05,time-right.time));
        return {...a,x:a.x+(a.vx||0)*age,y:a.y+(a.vy||0)*age};
      }
      return {...(fraction<1?b:a),x:b.x+(a.x-b.x)*fraction,y:b.y+(a.y-b.y)*fraction,
        angle:b.angle+wrap(a.angle-b.angle)*fraction,elevation:(b.elevation||0)+((a.elevation||0)-(b.elevation||0))*fraction};
    });
    return {actors,time};
  }
}

// Movement-only prediction uses the same World physics as the server. Combat,
// damage and cooldowns shown by the HUD always come from authoritative snapshots.
export class LocalMotion {
  constructor(data) {this.data=data;this.reset();}
  reset() {this.world=null;this.pending=[];this.seq=0;this.lastInput=null;this.lastSend=null;this.offset={x:0,y:0};this.lastRender=null;this.author=null;}
  motionInput(input) {return {...input,aim:input.lock ? (this.author?.angle ?? input.aim) : input.aim,fire:false,secondary:false,reload:false,skill:false};}
  accept(state,id,now) {
    const a=state.actors.find(a=>a.id===id);if(!a)return;
    const old=this.world?.actors.get(id);
    const previous=old?{x:old.x+this.offset.x,y:old.y+this.offset.y}:null;
    if (!this.world) this.world=new World(this.data,false,this.data.battleMap);
    const ack=a.inputSeq||0;
    const acknowledged=this.pending.filter(p=>p.seq<=ack).at(-1);
    if(acknowledged)this.lastInput=acknowledged.input;
    this.pending=this.pending.filter(p=>p.seq>ack).slice(-20);
    this.world.time=state.time;this.world.match=structuredClone(state.match);
    this.world.projectiles=[];this.world.events=[];this.world.points=[];
    const actor=structuredClone(a);
    actor.input=this.motionInput(this.lastInput||{x:0,y:0,aim:a.angle,slot:a.slot});
    this.world.actors=new Map([[id,actor]]);
    const hp=new Map((state.buildings||[]).map(b=>[b.id,b.hp]));
    for(const b of this.world.map?.obstacles||[])if(hp.has(b.id))b.hp=hp.get(b.id);
    let replay=0;
    for(const p of this.pending){if((replay+=p.dt)>.25)break;this.advance(id,p.input,p.dt);}
    const current=this.world.actors.get(id);
    const snap=!this.author||(this.author.attack?.skill && !a.attack?.skill)||a.hp<=0||a.stun||a.unitId!==this.author.unitId||this.author.hp<=0||Math.hypot(a.x-this.author.x,a.y-this.author.y)>300;
    this.offset=previous&&!snap&&Math.hypot(previous.x-current.x,previous.y-current.y)<180
      ?{x:previous.x-current.x,y:previous.y-current.y}:{x:0,y:0};
    this.author=a;this.received=now;
  }
  advance(id,input,dt) {
    this.world.input(id,this.motionInput(input));
    while (dt > 0.000001) {
      const step = Math.min(1/60, dt);
      this.world.step(step);
      dt -= step;
    }
    this.world.projectiles=[];this.world.events=[];
  }
  input(id,input,now) {
    const dt=this.lastSend==null?1/60:Math.max(0,Math.min(.05,(now-this.lastSend)/1000));
    this.lastSend=now;
    const seq=++this.seq;
    if(this.world&&now-this.received<300){
      this.pending.push({seq,input:{...input},dt});if(this.pending.length>120)this.pending.shift();
      this.advance(id,input,dt);
    }
    return seq;
  }
  render(author,now) {
    const a=this.world?.actors.get(author.id);
    if(!a||author.hp<=0||author.stun||author.awaitingSortie||now-this.received>300)return author;
    const dt=this.lastRender==null?0:Math.max(0,(now-this.lastRender)/1000);this.lastRender=now;
    const blend=Math.exp(-dt/.08);this.offset.x*=blend;this.offset.y*=blend;
    const ahead=Math.min(1/60,Math.max(0,(now-this.lastSend)/1000));
    const result = {...author,x:a.x+this.offset.x+(a.vx||0)*ahead,y:a.y+this.offset.y+(a.vy||0)*ahead,
      angle:author.lock?author.angle:a.angle,moving:a.moving,boosting:a.boosting,boostAge:a.boostAge,
      moveAngle:a.moveAngle,walkStart:a.walkStart,walkSpeed:a.walkSpeed};
    resolveMapCollision(this.world.map, result);
    return result;
  }
}
