import {isMeleeSlot} from './weapon-state.js';
import {mainSlots} from './catalog.js';
import {MinHeap} from './spatial-grid.js';
import { circleHitsMap, mapRayHit, mapMovementRayHit } from "./battle-map.js";
export const AI_UNITS = ["RGM_79", "MS_06F", "RGM_79_G", "MS_09"];
export function randomBot(data, serial, team = 1, random = Math.random) {
  const candidates=AI_UNITS.filter(id=>id===data.unit.id||data.roster?.[id]);if(!candidates.length)candidates.push(data.unit.id);
  const unit=candidates[Math.min(candidates.length-1,Math.floor(random()*candidates.length))];
  const model = unit === data.unit.id ? data : data.roster[unit];
  const kits = model.unit.aiWeaponKits?.length?model.unit.aiWeaponKits.map(id=>({id})):model.unit.weaponKits,
    kit =
      kits[Math.min(kits.length - 1, Math.floor(random() * kits.length))].id;
  return {
    id: `ai-${serial}`,
    name: `AI-Normal[${String.fromCharCode(65+Math.floor(random()*26))}${Math.floor(random()*100).toString().padStart(2,"0")}]`,
    difficulty: "normal",
    bot: true,
    team,
    ready: true,
    loadout: { unit, kit },
  };
}
const grids = new WeakMap();
function route(world, a, goal) {
  const map = world.map;
  if (!map) return [goal];
  const size = 100,
    cols = Math.ceil(map.width / size),
    rows = Math.ceil(map.height / size);
  let grid = grids.get(map);
  if (!grid || grid.version !== world.navigationVersion) {grid={version:world.navigationVersion,blocked:new Map(),edges:new Map()};grids.set(map,grid);}
  const blocked=k=>{if(!grid.blocked.has(k))grid.blocked.set(k,circleHitsMap(map,(k%cols)*size+50,Math.floor(k/cols)*size+50,42));return grid.blocked.get(k);};
  const blockedEdge=(a,b)=>{const key=Math.min(a,b)*cols*rows+Math.max(a,b);if(!grid.edges.has(key))grid.edges.set(key,mapMovementRayHit(map,(a%cols)*size+50,Math.floor(a/cols)*size+50,(b%cols)*size+50,Math.floor(b/cols)*size+50,36)!==Infinity);return grid.edges.get(key);};
  if(world.aiPathBudget!=null&&world.aiPathBudget--<=0)return null;
  const cell = (p) =>
    Math.max(0, Math.min(rows - 1, Math.floor(p.y / size))) * cols +
    Math.max(0, Math.min(cols - 1, Math.floor(p.x / size)));
  const start = cell(a);
  let end = cell(goal);
  if(blocked(end)){const origin=end;let best=Infinity;for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++){const x=origin%cols+dx,y=Math.floor(origin/cols)+dy;if(x<0||y<0||x>=cols||y>=rows)continue;const k=y*cols+x,d=dx*dx+dy*dy;if(d<best&&!blocked(k)){best=d;end=k;}}}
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
export function botInput(world, a, model) {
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
  const perceived=b=>b.hp>0&&!b.entryActive&&world.enemy(a,b)&&distance(b)<=(style.sight||1800)&&mapRayHit(world.map,a.x,a.y,b.x,b.y)===Infinity;
  let target = world.actors.get(a.aiTarget);
  if (
    !target ||
    !perceived(target) ||
    !world.enemy(a, target) ||
    world.time >= (a.aiRetargetAt || 0)
  ) {
    target = [...world.actors.values()]
      .filter(perceived)
      .sort((b, c) => distance(b) - distance(c))[0];
    a.aiTarget = target?.id;
    a.aiRetargetAt = world.time + 1.5 + style.strafe * 0.3;
  }
  let point=world.points.find(p=>p.id===a.aiObjective&&p.owner!==a.team);
  if(!point||world.time>=(a.aiObjectiveAt||0)){
    point=[...world.points].filter(p=>p.owner!==a.team).sort((b,c)=>{
      const score=p=>distance(p)*(1+.35*Math.sin(style.phase+(p.x+p.y)*.01));return score(b)-score(c);
    })[0];a.aiObjective=point?.id;a.aiObjectiveAt=world.time+4+style.strafe;
  }
  const goal = target || point || world.points[Math.floor(style.phase)%Math.max(1,world.points.length)];
  if (!goal) return { slot: a.primarySlot, aim: a.angle };
  const dist = distance(goal),
    clear = mapRayHit(world.map, a.x, a.y, goal.x, goal.y) === Infinity;
  const gun = model.weapons[a.primarySlot>0?a.primarySlot:a.secondarySlot??2],
    range = gun.tuning.range;
  const meleeSlots=mainSlots(model,a.kit).filter(slot=>isMeleeSlot(model,slot));
  const meleeSlot=meleeSlots.find(slot=>(a.weaponReady[slot]||0)<=world.time)??meleeSlots[0];
  const meleeRange = (model.weapons[meleeSlot]?.tuning.range||0) * 1.35;
  const pursuingMelee =
    !!target && (a.en <= 0 || style.personality === "brawler");
  if (
    target &&
    clear &&
    (dist < meleeRange + 30 || (target.stun && dist < 330)) &&
    world.time >= (a.aiMeleeReady || 0)
  ) {
    a.aiMeleeUntil = world.time + 1.4;
    a.aiMeleeReady = world.time + 2.8;
  }
  const melee = meleeSlot!==undefined && (
    (pursuingMelee && (a.en <= 0 || dist < meleeRange + 120)) ||
    (!!a.attack && isMeleeSlot(model,a.attack.slot)) ||
    (!!target && clear && world.time < (a.aiMeleeUntil || 0)));
  const slot = melee ? (a.attack&&!a.attack.skill?a.attack.slot:meleeSlot) : a.primarySlot;
  if(world.time>=(a.aiProgressAt||0)){
    if(a.aiProgress&&a.aiWasMoving&&Math.hypot(a.x-a.aiProgress.x,a.y-a.aiProgress.y)<12){a.aiPath=null;a.aiPathAt=0;}
    a.aiProgress={x:a.x,y:a.y};a.aiProgressAt=world.time+.8;
  }
  const travelClear=mapMovementRayHit(world.map,a.x,a.y,goal.x,goal.y,36)===Infinity;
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
    if (!travelClear&&(!a.aiPath || world.time >= (a.aiPathAt || 0))) {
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
  let dodging = false;
  a.aiDodgeDecisions ||= {};
  for (const [key, decision] of Object.entries(a.aiDodgeDecisions))
    if (world.time - decision.at > 5) delete a.aiDodgeDecisions[key];
  for (const p of world.projectiles) {
    const owner = world.actors.get(p.owner);
    if (!owner || !world.enemy(a, owner)) continue;
    const ground=p.groundTarget,remaining=p.flightRemaining??p.life;
    const blast=ground?((world.data.roster?.[p.unitId]||world.data).weapons[p.slot].nativePayload.ProjectileExplosionRange||35)*3:0;
    if(ground&&(remaining>1.4||Math.hypot(a.x+(a.vx||0)*Math.min(remaining,.4)-ground.x,a.y+(a.vy||0)*Math.min(remaining,.4)-ground.y)>blast+65))continue;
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
  const length = Math.max(1, Math.hypot(x, y));
  x /= length;
  y /= length;
  if (mapMovementRayHit(world.map,a.x,a.y,a.x+x*90,a.y+y*90,34)!==Infinity) {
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
      target &&
      dist < range
        ? target.id
        : null,
    fire:
      !!target &&
      clear &&
      dist < (melee || isMeleeSlot(model,slot) ? meleeRange + 25 : range * 0.95) &&
      (gun.fireMode!=="semi" || (!a.input.fire && a.cooldown<=0 && !a.switchUntil && !a.reload && !a.weaponHeatLocked[a.slot])) &&
      (melee || (gun.chargeSeconds ? (a.chargeElapsed||0)<gun.chargeSeconds : (!gun.lockSeconds || a.missileLockProgress>=1) && clock % style.volley < style.volley * 0.35)),
    reload: !gun.infiniteAmmo && a.ammo[a.primarySlot] === 0,
    boost:
      (dodging ||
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
