import {formationEligibility} from './formation-rules.js';
import {allowedInFactionBattle} from './faction-rules.js';
﻿import {isMeleeSlot} from './weapon-state.js';
import {mainSlots,loadoutCost,formationLoadouts} from './catalog.js';
import {MinHeap,SpatialGrid} from './spatial-grid.js';
import { circleHitsMap, mapRayHit, mapRayContact, nearestBuildingPoint, mapMovementRayHit } from "./battle-map.js";
function aiKits(model){return model.unit.aiWeaponKits?.length?model.unit.aiWeaponKits:model.unit.weaponKits.map(k=>k.id);}
function costAllowed(data,unit,kit,rules,budget=Infinity){if(!rules?.unitCostLimit&&!rules?.formationCostLimit&&budget===Infinity)return true;const cost=loadoutCost(data,unit,kit);return cost<=budget&&(!rules?.unitCostLimit||cost<=rules.unitCostLimit)&&(!rules?.formationCostLimit||cost<=rules.formationCostLimit);}
export function aiUnitCandidates(data,map=data.battleMap,rules=null,team=0){return [data,...Object.values(data.roster||{})].filter(m=>allowedInFactionBattle(m.unit,rules,team)&&(!rules?.unitCostLimit&&!rules?.formationCostLimit||aiKits(m).some(k=>costAllowed(data,m.unit.id,k,rules)))&&!m.unit.wip&&(map?.environment!=='space'||m.unit.stats.adaptability?.space>=90)).map(m=>m.unit.id);}
export function randomBot(data, serial, team = 1, random = Math.random, map=data.battleMap, rules=null) {
  const candidates=aiUnitCandidates(data,map,rules,team);if(!candidates.length)throw Error('No non-WIP units available for AI');
  let budget=rules?.formationCostLimit||Infinity;
  const formation=Array.from({length:4},()=>{
   const choices=candidates.flatMap(unit=>{const model=unit===data.unit.id?data:data.roster[unit];return aiKits(model).filter(kit=>costAllowed(data,unit,kit,rules,budget)).map(kit=>({unit,kit}));});
   if(!choices.length)return {unit:null,kit:null};
   const c=choices[Math.min(choices.length-1,Math.floor(random()*choices.length))];if(Number.isFinite(budget))budget-=loadoutCost(data,c.unit,c.kit);return c;
  });
  return {
    id: `ai-${serial}`,
    name: `AI-Normal[${String.fromCharCode(65+Math.floor(random()*26))}${Math.floor(random()*100).toString().padStart(2,"0")}]`,
    difficulty: "normal",
    bot: true,
    team,
    ready: true,
    loadout: { ...formation[0], formation:formation.map(c=>c.unit), formationKits:formation.map(c=>c.kit), inventory:Object.fromEntries(candidates.map(id=>[id,4])) },
  };
}
// One broad phase per simulation tick, shared by all bots. Include the entire
// future trajectory so fast projectiles and distant artillery impacts remain visible.
const threats=new WeakMap(),meleeCache=new WeakMap(),headquartersCache=new WeakMap();
function enemyHeadquarters(world,team){const map=world.map;if(!map)return [];let list=headquartersCache.get(map);if(!list){list=map.obstacles.filter(b=>b.headquarters);headquartersCache.set(map,list);}return list.filter(b=>b.owner!==team&&b.hp>0);}
function nearbyThreats(world,a){
 let state=threats.get(world);
 if(!state){state={grid:new SpatialGrid(512),time:NaN,out:[]};threats.set(world,state);}
 if(state.time!==world.time||state.source!==world.projectiles||state.count>world.projectiles.length){state.time=world.time;state.source=world.projectiles;state.count=0;state.grid.clear();}
 // New shots emitted earlier in this tick append to the existing grid, not a full rebuild.
 if(state.count<world.projectiles.length){
  for(let i=state.count;i<world.projectiles.length;i++){const p=world.projectiles[i];
   if(p.groundTarget){const model=world.data.roster?.[p.unitId]||world.data,r=(model.weapons[p.slot]?.nativePayload.ProjectileExplosionRange||35)*3+65;const g=p.groundTarget;state.grid.insert(p,g.x-r,g.y-r,g.x+r,g.y+r);}
   else{const d=p.speed*Math.min(.65,p.life),x=p.x+Math.cos(p.angle)*d,y=p.y+Math.sin(p.angle)*d;state.grid.insert(p,Math.min(p.x,x)-85,Math.min(p.y,y)-85,Math.max(p.x,x)+85,Math.max(p.y,y)+85);}
  }
  state.count=world.projectiles.length;
 }
 const rx=Math.abs(a.vx||0)*.4,ry=Math.abs(a.vy||0)*.4;return state.grid.query(a.x-rx,a.y-ry,a.x+rx,a.y+ry,state.out);
}
function cachedMeleeSlots(model,kit){let cache=meleeCache.get(model);if(!cache){cache=new Map();meleeCache.set(model,cache);}if(!cache.has(kit))cache.set(kit,mainSlots(model,kit).filter(slot=>isMeleeSlot(model,slot)));return cache.get(kit);}
function travelRayClear(world,a,goal){
 const c=a.aiTravelRay;
 if(!c||c.goal!==goal||c.version!==world.navigationVersion||world.time>=c.until||Math.abs(a.x-c.x)+Math.abs(a.y-c.y)>48||Math.abs(goal.x-c.gx)+Math.abs(goal.y-c.gy)>48){
  const clear=mapMovementRayHit(world.map,a.x,a.y,goal.x,goal.y,36)===Infinity;
  a.aiTravelRay={goal,version:world.navigationVersion,until:world.time+.12,x:a.x,y:a.y,gx:goal.x,gy:goal.y,clear};return clear;
 }return c.clear;
}
// Local spacing is sampled at 10 Hz; steering and collision remain full-rate.
function formationSeparation(world,a){
 if(world.time>=(a.aiSeparationAt||0)){
  a.aiSeparationAt=world.time+.1+(a.aiStyle.phase%1)*.025;let x=0,y=0;
  const radius=220,candidates=world.actorGrid?.cells.size?world.actorGrid.query(a.x-radius,a.y-radius,a.x+radius,a.y+radius):world.actors.values();
  for(const b of candidates){if(b===a||b.hp<=0||b.entryActive||b.team!==a.team)continue;let dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);if(d>=radius)continue;
   if(d<1){dx=a.id<b.id?-1:1;dy=0;d=1;}
   const weight=(1-d/radius)**2;x+=dx/d*weight;y+=dy/d*weight;
  }
  const length=Math.max(1,Math.hypot(x,y));a.aiSeparation={x:x/length,y:y/length};
 }return a.aiSeparation;
}
const targetLoads=new WeakMap();
function targetLoad(world,team,id){let entry=targetLoads.get(world);if(!entry||entry.time!==world.time){entry={time:world.time,counts:new Map()};for(const b of world.actors.values())if(b.hp>0&&b.aiTarget){const key=b.team+':'+b.aiTarget;entry.counts.set(key,(entry.counts.get(key)||0)+1);}targetLoads.set(world,entry);}return entry.counts.get(team+':'+id)||0;}
const grids = new WeakMap();
function route(world,a,goal){if(!world.profileAI)return findRoute(world,a,goal);const t=performance.now();try{return findRoute(world,a,goal);}finally{world.profileAI.pathMs=(world.profileAI.pathMs||0)+performance.now()-t;world.profileAI.paths=(world.profileAI.paths||0)+1;}}
function findRoute(world, a, goal) {
  const map = world.map;
  if (!map) return [goal];
  const size = 100,
    cols = Math.ceil(map.width / size),
    rows = Math.ceil(map.height / size);
  let grid = grids.get(map);
  if (!grid || grid.version !== world.navigationVersion) {grid={version:world.navigationVersion,blocked:new Map(),edges:new Map(),goals:new Map()};grids.set(map,grid);}
  // HQ occupancy is checked on directed edges: a deployment inside HQ may leave,
  // while a route approaching from outside must not enter. Cache ordinary solids only.
  const blocked=k=>{if(!grid.blocked.has(k))grid.blocked.set(k,circleHitsMap(map,(k%cols)*size+50,Math.floor(k/cols)*size+50,42,o=>!o.headquarters));return grid.blocked.get(k);};
  const blockedEdge=(a,b)=>{const key=a*cols*rows+b;if(!grid.edges.has(key))grid.edges.set(key,mapMovementRayHit(map,(a%cols)*size+50,Math.floor(a/cols)*size+50,(b%cols)*size+50,Math.floor(b/cols)*size+50,36)!==Infinity);return grid.edges.get(key);};
  if(world.aiPathBudget!=null&&world.aiPathBudget--<=0)return null;
  const cell = (p) =>
    Math.max(0, Math.min(rows - 1, Math.floor(p.y / size))) * cols +
    Math.max(0, Math.min(cols - 1, Math.floor(p.x / size)));
  const start = cell(a);
  let end = cell(goal);
  const blockedGoal=k=>{if(!grid.goals.has(k))grid.goals.set(k,circleHitsMap(map,(k%cols)*size+50,Math.floor(k/cols)*size+50,42));return grid.goals.get(k);};
  if(blockedGoal(end)){const origin=end;let best=Infinity;for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++){const x=origin%cols+dx,y=Math.floor(origin/cols)+dy;if(x<0||y<0||x>=cols||y>=rows)continue;const k=y*cols+x,d=dx*dx+dy*dy;if(d<best&&!blockedGoal(k)){best=d;end=k;}}}
  const h = (i) =>
    Math.abs((i % cols) - (end % cols)) +
    Math.abs(Math.floor(i / cols) - Math.floor(end / cols));
  const open = new MinHeap(),
    cost = new Map([[start, 0]]),
    parent = new Map(),
    closed = new Set();
  open.push(start,h(start));
  let expanded=0,closest=start;
  while (open.length && expanded++<4096) {
    const n = open.pop();
    if(h(n)<h(closest))closest=n;
    if (n === end) {
      const result = [];
      let v = end;
      while (v !== start) {
        result.push({
          x: (v % cols) * size + 50,
          y: Math.floor(v / cols) * size + 50,
        });
        v = parent.get(v);
      }
      result.reverse();
      if(result.length&&mapMovementRayHit(map,a.x,a.y,result[0].x,result[0].y,36)!==Infinity)result.unshift({x:(start%cols)*size+50,y:Math.floor(start/cols)*size+50});
      return result;
    }
    if (closed.has(n)) continue;
    closed.add(n);
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const x = (n % cols) + dx,
        y = Math.floor(n / cols) + dy,
        k = y * cols + x;
      if (
        x < 0 ||
        y < 0 ||
        x >= cols ||
        y >= rows ||
        blocked(k) ||
        closed.has(k) ||
        blockedEdge(n,k)
      )
        continue;
      const next = cost.get(n) + 1;
      if (next < (cost.get(k) ?? Infinity)) {
        cost.set(k, next);
        parent.set(k, n);
        open.push(k,next+h(k));
      }
    }
  }
  const partial=[];for(let n=closest;n!==start;n=parent.get(n))partial.push({x:(n%cols)*size+50,y:Math.floor(n/cols)*size+50});return partial.reverse();
}
export function botInput(world,a,model){if(!world.profileAI)return decideBotInput(world,a,model);const t=performance.now();try{return decideBotInput(world,a,model);}finally{world.profileAI.totalMs=(world.profileAI.totalMs||0)+performance.now()-t;world.profileAI.decisions=(world.profileAI.decisions||0)+1;}}
function decideBotInput(world, a, model) {
  if (!a.aiStyle) {
    let seed = (2166136261 ^ (world.aiSeed||0)) >>> 0;
    for (const ch of a.id)
      seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619) >>> 0;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    a.aiStyle = {
      phase: random() * 20,
      objectiveBias:.7+random()*.8,
      sight:1600+random()*500,
      range: 0.58 + random() * 0.34,
      strafe: 0.7 + random() * 2.2,
      volley: 1.8 + random() * 2.4,
      secondary: 7 + random() * 4,
      side: random() < 0.5 ? -1 : 1,
      personality: ["balanced", "brawler", "ranged"][Math.floor(random() * 3)],
      dodgeChance: 0.15 + random() * 0.15,
      reaction: 0.12 + random() * 0.12,
      seed: Math.floor(random() * 4294967296),
      aimDelay: 0.25 + random() * 0.2,
      aimError: 0.055 + random() * 0.055,
      prediction: 0.55 + random() * 0.2,
    };
  }
  const style = a.aiStyle,
    clock = world.time + style.phase;
  const distance = (b) => Math.hypot(b.x - a.x, b.y - a.y);
  const aliveEnemy=b=>b&&!b.opticalCloaked&&b.hp>0&&!b.entryActive&&world.enemy(a,b)&&distance(b)<=(style.sight||1800);
  const perceived=b=>aliveEnemy(b)&&mapRayHit(world.map,a.x,a.y,b.x,b.y)===Infinity;
  let target = world.actors.get(a.aiTarget);
  if(!aliveEnemy(target)){target=null;a.aiTarget=null;}
  // Perception runs at 8鈥?0 Hz; firing, aim, movement and reaction timers still run every tick.
  if(world.time>=(a.aiPerceptionAt||0)){
    a.aiPerceptionAt=world.time+.1+(style.phase%1)*.025;
    if(target&&!perceived(target)){target=null;a.aiTarget=null;}
    if(!target||world.time>=(a.aiRetargetAt||0)){
      let nearest=Infinity,chosen=null;
      const sight=style.sight||1800;
      const candidates=world.actorGrid?.cells.size?world.actorGrid.query(a.x-sight,a.y-sight,a.x+sight,a.y+sight):world.actors.values();
      for(const b of candidates){if(!aliveEnemy(b))continue;const d=distance(b)*(1+.22*Math.max(0,targetLoad(world,a.team,b.id)-(a.aiTarget===b.id?1:0)));if(d<nearest&&perceived(b)){nearest=d;chosen=b;}}
      target=chosen;a.aiTarget=target?.id;a.aiRetargetAt=world.time+1.5+style.strafe*.3;
    }
  }
  const hq=enemyHeadquarters(world,a.team).reduce((best,b)=>!best||distance(b)<distance(best)?b:best,null);
  let point=world.points.find(p=>p.id===a.aiObjective&&p.owner!==a.team);
  if(!point||world.time>=(a.aiObjectiveAt||0)){
    let best=Infinity;point=null;
    for(const p of world.points){if(p.owner===a.team)continue;
      const d=distance(p),remaining=hq?Math.hypot(p.x-hq.x,p.y-hq.y):0;
      if(hq&&d+remaining>distance(hq)*1.35+600)continue;
      const score=(d+remaining*.25)*(1+.12*Math.sin(style.phase+(p.x+p.y)*.01));
      if(score<best){point=p;best=score;}
    }
    a.aiObjective=point?.id;a.aiObjectiveAt=world.time+4+style.strafe;
  }
  if(!target&&!point&&hq){const edge=nearestBuildingPoint(hq,a.x,a.y);a.aiHQGoal??={headquarters:true,vx:0,vy:0};Object.assign(a.aiHQGoal,edge,{id:hq.id,hp:hq.hp});target=a.aiHQGoal;}
  const goal = target || point;
  if((a.lastMeleeEnd||0)>0&&a.aiLastMeleeEnd!==a.lastMeleeEnd){a.aiLastMeleeEnd=a.lastMeleeEnd;a.aiDisengageUntil=world.time+1.6;a.aiMeleeUntil=0;a.aiMeleeReady=Math.max(a.aiMeleeReady||0,world.time+1.8);}
  const activeMelee=!!a.attack&&!a.attack.skill&&isMeleeSlot(model,a.attack.slot);
  if(activeMelee&&target)a.aiMeleeOpponent={x:target.x,y:target.y};
  const disengaging=!activeMelee&&world.time<(a.aiDisengageUntil||0);
  if (!goal) return { slot: a.primarySlot, aim: a.angle };
  const dist = distance(goal),
    clear = !!target && (()=>{const ray=mapRayContact(world.map,a.x,a.y,goal.x,goal.y);return ray.t===Infinity||(target.headquarters&&ray.obstacle?.id===target.id);})();
  const gun = model.weapons[a.primarySlot>0?a.primarySlot:a.secondarySlot??2],
    range = gun.tuning.range;
  const meleeSlots=cachedMeleeSlots(model,a.kit);
  const meleeSlot=meleeSlots.find(slot=>(a.weaponReady[slot]||0)<=world.time)??meleeSlots[0];
  const meleeRange = (model.weapons[meleeSlot]?.tuning.range||0) * 1.35;
  const pursuingMelee =
    !!target && !disengaging && (a.en <= 0 || style.personality === "brawler");
  if (
    target && !disengaging &&
    clear &&
    (dist < meleeRange + 30 || (target.stun && dist < 330)) &&
    world.time >= (a.aiMeleeReady || 0)
  ) {
    a.aiMeleeUntil = world.time + 1.4;
    a.aiMeleeReady = world.time + 2.8;
  }
  const melee = meleeSlot!==undefined && !disengaging && (
    (pursuingMelee && (a.en <= 0 || dist < meleeRange + 120)) ||
    (!!a.attack && isMeleeSlot(model,a.attack.slot)) ||
    (!!target && clear && world.time < (a.aiMeleeUntil || 0)));
  const slot = melee ? (a.attack&&!a.attack.skill?a.attack.slot:meleeSlot) : a.primarySlot;
  if(world.time>=(a.aiProgressAt||0)){
    if(a.aiProgress&&a.aiWasMoving&&Math.hypot(a.x-a.aiProgress.x,a.y-a.aiProgress.y)<12){a.aiPath=null;a.aiPathAt=0;}
    a.aiProgress={x:a.x,y:a.y};a.aiProgressAt=world.time+.8;
  }
  const travelClear=travelRayClear(world,a,goal);
  const dx = (goal.x - a.x) / Math.max(1, dist),
    dy = (goal.y - a.y) / Math.max(1, dist);
  let x = 0,
    y = 0;
  if (
    !target ||
    !clear ||
    dist >
      (melee || pursuingMelee ? meleeRange * 0.7 : range * style.range * 1.08)
  ) {
    if (!travelClear&&world.time >= (a.aiPathAt || 0)) {
      const path=route(world,a,goal);
      if(path){a.aiPath=path;a.aiPathAt=world.time+.65+style.strafe*.2;}
      else a.aiPathAt=world.time+.05;
    }
    a.aiPath||=[];
    while (a.aiPath.length && distance(a.aiPath[0]) < 12) a.aiPath.shift();
    const next = travelClear ? goal : a.aiPath[0];
    if (next) {
      const d = Math.max(1, distance(next));
      x = (next.x - a.x) / d;
      y = (next.y - a.y) / d;
    }
  } else if (target && !melee) {
    const side = (Math.floor(clock / style.strafe) % 2 ? 1 : -1) * style.side;
    const retreat = dist < range * style.range * 0.8 ? -0.8 : 0;
    x = dx * retreat - dy * side;
    y = dy * retreat + dx * side;
  }
  // Hold the capture area instead of crossing it and abandoning progress.
  if(!target&&goal&&dist<(goal.radius||100)*.45){x=0;y=0;}
  if(disengaging){const from=a.aiMeleeOpponent||goal,rx=a.x-from.x,ry=a.y-from.y,d=Math.hypot(rx,ry)||1;x=rx/d;y=ry/d;if(Math.abs(x)+Math.abs(y)<.01){x=-Math.cos(a.angle);y=-Math.sin(a.angle);}}
  let dodging = false;
  a.aiDodgeDecisions ||= {};
  if(world.time>=(a.aiDodgeCleanupAt||0)){a.aiDodgeCleanupAt=world.time+1;for (const key in a.aiDodgeDecisions)if(world.time-a.aiDodgeDecisions[key].at>5)delete a.aiDodgeDecisions[key];}
  for (const p of nearbyThreats(world,a)) {
    const owner = world.actors.get(p.owner);
    if (!owner || !world.enemy(a, owner)) continue;
    const ground=p.groundTarget,remaining=p.flightRemaining??p.life;
    const blast=ground?((world.data.roster?.[p.unitId]||world.data).weapons[p.slot].nativePayload.ProjectileExplosionRange||35)*3:0;
    if(ground&&(remaining>1.4||Math.hypot(a.x+(a.vx||0)*Math.min(remaining,.4)-ground.x,a.y+(a.vy||0)*Math.min(remaining,.4)-ground.y)>blast+65))continue;
    if(!ground){const reach=Math.max(0,p.speed)*Math.min(.65,p.life)+85;if(Math.abs(a.x-p.x)>reach||Math.abs(a.y-p.y)>reach)continue;}
    const vx = Math.cos(p.angle) * p.speed,
      vy = Math.sin(p.angle) * p.speed;
    const rx = a.x - p.x,
      ry = a.y - p.y;
    const t = (rx * vx + ry * vy) / (p.speed * p.speed || 1);
    if (!ground && (
      t < 0 ||
      t > 0.65 ||
      t > p.life ||
      Math.hypot(rx - vx * t, ry - vy * t) > 85
    ))
      continue;
    const key = p.id ?? `${p.owner}:${p.x}:${p.y}`;
    let decision = a.aiDodgeDecisions[key];
    if (!decision) {
      style.seed = (Math.imul(style.seed || 1, 1664525) + 1013904223) >>> 0;
      decision = a.aiDodgeDecisions[key] = {
        at: world.time,
        accepted: style.seed / 4294967296 < (style.dodgeChance ?? 0.22),
      };
    }
    if (
      !decision.accepted ||
      world.time - decision.at < (style.reaction ?? 0.18) ||
      world.time < (a.aiDodgeReady || 0)
    )
      continue;
    a.aiDodgeUntil = world.time + (ground?Math.min(1.2,remaining+.15):.3);
    a.aiDodgeReady = world.time + 1.6;
    const side = Math.sign(rx * -vy + ry * vx) || style.side;
    x = -Math.sin(p.angle) * side;
    y = Math.cos(p.angle) * side;
    if(ground){const awayX=a.x-ground.x,awayY=a.y-ground.y,d=Math.hypot(awayX,awayY);if(d>1){x=awayX/d;y=awayY/d;}}
    a.aiDodgeVector = { x, y };
    dodging = true;
    break;
  }
  if (world.time < (a.aiDodgeUntil || 0)) {
    ({ x, y } = a.aiDodgeVector);
    dodging = true;
  }
  if(!activeMelee&&!dodging){const separation=formationSeparation(world,a);x+=separation.x*1.8;y+=separation.y*1.8;
    // Different approach sides avoid a single queue towards the same opponent.
    if(target&&travelClear&&dist>range*.9&&!disengaging){const flank=Math.sin(style.phase)*.5;x-=dy*flank;y+=dx*flank;}
  }
  const length = Math.max(1, Math.hypot(x, y));
  x /= length;
  y /= length;
  if ((x||y)&&mapMovementRayHit(world.map,a.x,a.y,a.x+x*90,a.y+y*90,34)!==Infinity) {
    const alternatives = [
      [-y, x],
      [y, -x],
      [-x, -y],
    ];
    const next = alternatives.find(
      ([vx, vy]) => mapMovementRayHit(world.map,a.x,a.y,a.x+vx*90,a.y+vy*90,34)===Infinity,
    );
    [x, y] = next || [0, 0];
  }
  if (
    target &&
    (!a.aiObservation ||
      a.aiObservation.id !== target.id ||
      world.time >= a.aiObserveAt)
  ) {
    a.aiObservation = {
      id: target.id,
      x: target.x,
      y: target.y,
      vx: target.vx || 0,
      vy: target.vy || 0,
    };
    a.aiObserveAt = world.time + (style.aimDelay || 0.35);
  }
  a.aiWasMoving=Math.hypot(x,y)>.1;
  const observed = a.aiObservation || goal;
  const flight =
    (dist / Math.max(1, gun.tuning.speed)) * (style.prediction || 0.65);
  const origin = target && !melee ? world.muzzle?.(a,slot) || a : a;
  const aim =
    target && !melee
      ? Math.atan2(
          observed.y + observed.vy * flight - origin.y,
          observed.x + observed.vx * flight - origin.x,
        )
      : Math.atan2(goal.y - a.y, goal.x - a.x);
  return {
    x,
    y,
    aim:
      aim +
      (target && !melee
        ? Math.min(style.aimError || .08, Math.atan2((12+(style.aimError||.08)*100)*(Math.hypot(observed.vx||0,observed.vy||0)<5?.55:1),Math.max(1,dist))) *
          (Math.sin(clock * 1.7) + 0.35 * Math.sin(clock * 3.1))
        : 0),
    slot,
    aimX:target?observed.x:undefined,aimY:target?observed.y:undefined,
    lock:
      gun.category === "missile" &&
      target && !target.headquarters &&
      dist < range
        ? target.id
        : null,
    fire:
      !!target &&
      clear &&
      dist < (melee || isMeleeSlot(model,slot) ? meleeRange + 25 : range * 0.95) &&
      (gun.fireMode!=="semi" || (!a.input.fire && a.cooldown<=0 && !a.switchUntil && !a.reload && !a.weaponHeatLocked[a.slot])) &&
      (melee || (gun.chargeSeconds ? (a.chargeElapsed||0)<gun.chargeSeconds : (!gun.lockSeconds || target.headquarters || a.missileLockProgress>=1) && clock % style.volley < style.volley * 0.35)),
    reload: !gun.infiniteAmmo && a.ammo[a.primarySlot] === 0,
    boost:
      (dodging || disengaging ||
        ((melee || pursuingMelee) && dist > meleeRange) ||
        dist > range * 0.95) &&
      a.heat < (model.unit.boostCapacity ?? 100) * .75 &&
      !a.overheated,
    system: !!target && !a.systemId && a.hp>model.unit.stats.hp*.3 && world.time>(a.systemReady||0)+((a.id.length*7)%5),
    flight: !!target && !a.flying && !a.overheated && a.heat<model.unit.boostCapacity*.35 && world.time>(a.flightReady||0)+1,
    secondary:
      !!target && clear && dist < (model.weapons[a.secondarySlot??2]?.tuning.range||720) && clock % style.secondary < 0.15,
  };
}

// Revalidate at launch too: room maps can change after bots were added.
export function adaptBotLoadout(data,bot,map,rules=null){
 const candidates=aiUnitCandidates(data,map,rules,bot.team),allowed=new Set(candidates);
 const ids=bot.loadout?.formation||[bot.loadout?.unit];
 if(ids.some(id=>id&&!allowed.has(id))||formationEligibility(data,formationLoadouts(data,bot.loadout),rules,bot.team).invalid)bot.loadout=randomBot(data,0,bot.team,Math.random,map,rules).loadout;
 return bot.loadout;
}
