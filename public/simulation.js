import {ProjectilePool,compactProjectiles,copyProjectile} from './projectile-pool.js';
import {hasCombatSkill,skillDpMultiplier,rearCritical,startEvasion,advanceEvasion} from './combat-skills.js';
import {recoverStun} from './status-effects.js';
import {formationEligibility} from './formation-rules.js';
import {allowedInFactionBattle} from './faction-rules.js';
import {tryClash,updateClashes,repel} from './melee-clash.js';
import {initPhase,phaseActive,phaseRatio,absorbPhase,togglePhase,updateCloak} from './phase-shift.js';
import {steerVehicle,vehicleFireAngle,beginTurretSweep,bombRelease,noMovementCollision,shipCanFire} from './vehicle-controller.js';
import {muzzlePosition,aimingPosition} from './skeleton.js';
import {reducedTurnSpeed} from './equipment-penalties.js';
import {tryMeleeCounter,counterStance,finisherDamageComponents,clashFinisherDP} from './melee-counter.js';
import {prepareHeadquarters,buildingAcceptsWeapon,recoverAtHeadquarters} from './headquarters.js';
import {isTankUnit,isHoverUnit,inertiaMultiplier} from './movement-profile.js';
import {adaptabilitySpeed} from './environment-mobility.js';
import {shieldBoxes,shieldRay,bodyRay} from './shield-hitbox.js';
import {advanceHeight,waterAt} from './water-map.js';
import {splashDamageWeapon} from './damage-profile.js';
import {initialTeamStrength} from './room-limits.js';
import {deploymentPoints,resolveDeployment} from './deployment-points.js';
import {shotSpreadDegrees,seededUnit,mortarOffset} from './weapon-accuracy.js';
import {isMeleeSlot,meleeAction,activeMeleeCombo,secondaryFireBlocked} from './weapon-state.js';
import {isSniper} from './sniper-scope.js';
import {SpatialGrid,readMapCandidates} from './spatial-grid.js';
import {canIntercept,interceptionClass} from './weapon-parameters.js';
import {splashRadii} from './splash.js';
import {applyWeaponStatus,updateBurn} from './status-effects.js';
import {updateFlame} from './flamethrower.js';
import {updateArtillery} from "./artillery.js";
import {updateAbilities,systemSpeed,systemAttackBonus,flightAbility,systemAbility} from "./unit-abilities.js";
import { entryPose, ENTRY_STYLES } from "./entry-animation.js";
import { inLockView, lockViewPan } from "./combat-view.js";
import {
  teamSpawn,
  resolveMapCollision,
  mapRayHit,
  mapRayContact,
  nearestBuildingPoint,
} from "./battle-map.js";
import { loadoutCost,respawnSeconds,unitData, kitSlot, normalizeLoadout, formationLoadouts, mainSlots, secondarySlots } from "./catalog.js";
import { movementDirection, locomotionKey } from "./animation-state.js";
import { botInput } from "./ai.js";
const pressBurst = w => w?.fireMode==='burst' && (w.volley?.count===3 || w.burst?.count===3);
// Real-time adaptations live here; imported source data remains unmodified.
export const TUNING = Object.freeze({
  world: 3200,
  radius: 32,
  projectileHitRadius: 32 * 1.25,
  scale: 2.6,
  speedScale: 240,
  boostDrain: 190,
  boostCooldown: 0.1,
  energyRegen: 0,
  lockRange: 1100,
  respawn: 10,
});
export const WEAPON_TUNING = [
  { magazine: 0, reload: 0, interval: 0.75, windup: 0, range: 140, speed: 0 },
  {
    magazine: 8,
    reload: 2.2,
    interval: 0.5,
    windup: 0.25,
    range: 1000,
    speed: 1500,
  },
  {
    magazine: 60,
    reload: 2.8,
    interval: 0.1,
    windup: 0,
    range: 750,
    speed: 1800,
  },
];
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function cleanInput(v = {}) {
  return {
    vehicleKeyboard:v.vehicleKeyboard===true,
    x: clamp(Number(v.x) || 0, -1, 1),
    y: clamp(Number(v.y) || 0, -1, 1),
    aim: Number.isFinite(v.aim) ? wrap(v.aim) : -Math.PI / 2,
    artillery:v.artillery&&Number.isSafeInteger(v.artillery.nonce)&&[v.artillery.x,v.artillery.y].every(Number.isFinite)?{slot:Math.floor(v.artillery.slot),x:v.artillery.x,y:v.artillery.y,nonce:v.artillery.nonce}:null,
    fire: v.fire === true,
    scoped:v.scoped===true,
    boost: v.boost === true,
    guard: v.guard === true,
    reload: v.reload === true,
    secondary: v.secondary === true,
    cycleSecondary:v.cycleSecondary===true,
    transform:v.transform===true,
    skill: v.skill === true,
    system: v.system === true,boostSystem:v.boostSystem===true,
    flight: v.flight === true,
    slot: Number.isInteger(v.slot)
      ? v.slot>=0 && v.slot<=255
        ? v.slot
        : 1
      : 1,
    aimX: Number.isFinite(v.aimX)?v.aimX:null,
    aimY: Number.isFinite(v.aimY)?v.aimY:null,
    aimZoom: clamp(Number(v.aimZoom)||.5,.4/.9,1.25),
    viewX: lockViewPan(v.viewX,v.viewY).x,
    viewY: lockViewPan(v.viewX,v.viewY).y,
    lock: typeof v.lock === "string" ? v.lock.slice(0, 40) : null,
  };
}
// Fixed screen axes, independent of aim and lock. Diagonals retain the same speed.
export function weaponTuning(data, slot) {
  return data.weapons[slot].tuning || WEAPON_TUNING[slot];
}
export function movementVelocity(unit, actor, input) {
  if (actor.stun) return { x: 0, y: 0 };
  if(actor.boosting&&!(input.vehicleKeyboard&&['aircraft','ship'].includes(unit.vehicleController?.type))&&Math.hypot(input.x,input.y)<.01)input={...input,x:Math.cos(actor.angle),y:Math.sin(actor.angle)};
  const length = Math.max(1, Math.hypot(input.x, input.y));
  let speed;
  if (unit.mobility || (unit.duel && unit.balanceSource !== "ProjectGreed")) {
    const d = unit.mobility || unit.duel,
      direction = movementDirection({
        angle: actor.angle,
        moveAngle: Math.atan2(input.y, input.x),
      });
    const prefix = actor.boosting ? "boost" : "move";
    const modifier =
      d[
        prefix +
          (direction === "Front"
            ? "Front"
            : direction === "Back"
              ? "Back"
              : "Side") +
          "SpeedModifier"
      ];
    speed = actor.boosting ? d.boostSpeed : d.moveSpeed;
    if (actor.shield > 0)
      speed =
        speed *
          (d.shield[
            actor.boosting
              ? "shieldBoostSpeedPerBuff"
              : "shieldMoveSpeedPerBuff"
          ] ?? 1) +
        (d.shield[
          actor.boosting
            ? "shieldBoostSpeedFixedBuff"
            : "shieldMoveSpeedFixedBuff"
        ] || 0);
    speed *=
      d.worldScale * modifier * (actor.guarding && !actor.boosting ? 0.65 : 1);
  } else
    speed =
      (actor.boosting
        ? unit.sourceStats.boostSpeed
        : unit.sourceStats.walkSpeed) *
      TUNING.speedScale *
      (actor.guarding && !actor.boosting ? 0.65 : 1);
  if(actor.boosting)speed=Math.max(0,speed+(unit.equipmentBoostSpeedPenalty||0));
  if(actor.boosting&&(actor.boostAge??0)<.5-1e-9)speed*=1.5*(hasCombatSkill(unit,'forced_injection')?1.1:1);
  if(actor.counterStance&&!actor.attack&&!actor.stun)speed*=.5;
  if(unit.vehicleController){const keyboard=input.vehicleKeyboard&&['aircraft','ship'].includes(unit.vehicleController.type);const throttle=keyboard?(input.y>0?-input.y*(unit.vehicleController.type==='aircraft'?.25:.5):-input.y|| (actor.boosting?1:0)):Math.min(1,Math.hypot(input.x,input.y));return {x:Math.cos(actor.angle)*speed*throttle,y:Math.sin(actor.angle)*speed*throttle};}
  return { x: (input.x / length) * speed, y: (input.y / length) * speed };
}
export class World {
  constructor(data, bots = true, map = null) {
    this.map = map ? prepareHeadquarters(structuredClone(map)) : null;
    this.width = map?.width || TUNING.world;
    this.height = map?.height || TUNING.world;
    this.data = data;
    this.time = 0;
    this.aiSeed=Math.floor(Math.random()*4294967296);
    this.match = { remaining: 600, gauge: [5000, 5000], ended: false };
    this.actors = new Map();
    this.actorGrid=new SpatialGrid(256,true);this.nearbyActors=[];this.interceptionGrids=new Map();this.nearbyInterceptors=[];
    this.projectiles = [];this.projectilePool=new ProjectilePool();
    this.events = [];
    this.serial = 0;
    this.points = (map?.points || []).map((p) => ({
      ...p,
      radius: (p.radius || 100) * 2,
      owner: null,
      progress: 0,
      capturing: null,
    }));
    this.killFeed = [];
    if (bots)
      for (let i = 0; i < 3; i++)
        this.add(
          `drone-${i + 1}`,
          true,
          map ? null : 1300 + i * 300,
          map ? null : 1300,
        );
  }
  add(id, bot = false, x = null, y = null, unitId = "RGM_79") {
    const team=bot?1:0;
    let spawn=this.map?.spawns[team]??{x:1600,y:1750};
    if(this.map&&(x==null||y==null)){
      spawn=teamSpawn(this.map,team,this.actors.size,[...this.actors.values()]);
    }
    x ??= spawn.x;
    y ??= spawn.y;
    const data = unitData(this.data, unitId);
    const u = data.unit;
    const a = {
      id,
      unitId,
      bot,
      team: bot ? 1 : 0,
      heat: 0,
      boostHeld: false,
      systemId:null,systemStartedAt:0,systemUntil:0,systemReady:0,systemCharge:0,systemHeld:false,
      flying:false,flightHeld:false,flightReady:0,flightPending:false,
      boostCooldown: 0,
      dp: 0,
      dpLast: -10,
      stun: null,
      disabledMotion: null,
      stunUntil: 0,
      dpProtection: 0,
      switchUntil: 0,
      switchStart: 0,
      vx: 0,
      vy: 0,
      x,
      y,
      spawnX: x,
      spawnY: y,
      angle: spawn.angle ?? -Math.PI / 2,
      hp: u.stats.hp,
      psHp:u.abilities?.find(s=>s.type==='phase_shift')?.hp||0,psRequested:true,psEnergySpent:0,psEnergySeen:0,opticalCloaked:false,
      shield: u.shield.hp,
      en: u.stats.en,
      slot: 1,
      ammo: data.weapons.map((w, slot) => weaponTuning(data, slot).magazine),
      spareMagazines: data.weapons[2].duel?.spareMagazines ?? 3,
      weaponHeat: data.weapons.map(() => 0),
      weaponHeatLocked: data.weapons.map(() => false),
      weaponCooling: data.weapons[1].duel?.coolingCapacity ?? 100,
      weaponOverheated: false,
      boostAge: 0,
      elevation: 1,
      moveVX: 0,
      moveVY: 0,
      comboIndex: -1,
      lastMeleeCounter:false,
      counterStance:null,counterRevision:0,
      lastMeleeEnd: -10,
      lastShot: data.weapons.map(() => -10),
      kit: (data.unit.defaultWeaponKit||data.unit.weaponKits[0].id),
      primarySlot: 1,
      secondaryEnabled: secondarySlots(data,(data.unit.defaultWeaponKit||data.unit.weaponKits[0].id)).length>0,
      secondarySlot:secondarySlots(data,(data.unit.defaultWeaponKit||data.unit.weaponKits[0].id))[0]??2,
      secondarySwitchPending:false,transformed:false,transformReady:0,transformPending:false,
      cooldown: 0,
      weaponReady: data.weapons.map(() => 0),
      scoped:false,shotBarrels:[],secondaryReload:0,secondaryReloadSlot:null,secondaryReloadStart:0,
      reload: 0,
      reloadPending: false,
      reloadSlot: null,
      secondaryHeld: false,
      secondaryPending: false,
      secondaryClip:null,secondaryClipStart:0,secondaryClipUntil:0,
      secondaryNext: 0,
      secondaryReady: 0,
      secondaryRemaining: 0,
      lock: null,
      moving: false,
      walkStart: 0,
      walkSpeed: 0,
      moveAngle: -Math.PI / 2,
      boosting: false,
      guarding: false,
      overheated: false,
      dead: 0,
      deathPending:false, exploded:false, explosionAt:null,
      unitReadyAt:{},deploymentSlot:0,
      kills: 0,
      score: 0,
      spawnProtectedUntil: 0,
      deaths: 0,
      assists: 0,
      damageDealt: 0,
      clip: "Common_Idle",
      clipStart: 0,
      animationEnd: 0,
      clipOnce: false,
      attack: null,
      input: cleanInput(),
      aiTimer: 1.5 + this.actors.size,
    };
    this.actors.set(id, a);
    return a;
  }
  awaitDeployment(a) {
    a.hp = 0;
    a.dead = 0;
    a.awaitingSortie = true;
    a.attack = null;
    a.boosting = a.moving = false;
  }
  deployOptions(a){
    return formationEligibility(this.data,a.deploymentRoster??[{unit:a.unitId,kit:a.kit}],this.match.factionRules,a.team).entries.filter(c=>c.allowed).map(c=>({...c,formationSlot:c.index})).filter(c=>allowedInFactionBattle(unitData(this.data,c.unit).unit,this.match.factionRules,a.team)&&(this.data.roster?.[c.unit]||c.unit===this.data.unit.id)&&(a.unitReadyAt?.[a.deploymentRoster?c.formationSlot:c.unit]||0)<=this.time);
  }
  randomDeployment(a){const options=deploymentPoints(this.map,this.points,a.team);return options[Math.floor(Math.random()*options.length)]?.id||"base";}
  selectDeployment(id,loadout,spawnId="base"){
    const a=this.actors.get(id);if(!a||a.hp>0||this.match.ended)return false;
    const chosen=this.deployOptions(a).find(c=>c.unit===loadout?.unit&&c.kit===loadout?.kit&&(loadout.formationSlot==null||c.formationSlot===loadout.formationSlot));if(!chosen)return false;
    if(!resolveDeployment(this.map,this.points,a.team,spawnId))return false;
    a.deploymentChoice={...chosen,spawnId};return true;
  }
  deploy(id, loadout, spawnId = null) {
    const a = this.actors.get(id);
    if (!a || (a.hp > 0 && this.match.phase!=="selection") || a.dead > 0 || this.match.ended) return false;
    if(this.match.phase&&this.match.phase!=="active"&&this.match.phase!=="selection")return false;
    if (a.deploymentRoster) {
      const chosen = this.deployOptions(a).find(c => c.unit === loadout?.unit && (!loadout.kit || c.kit === loadout.kit)&&(loadout.formationSlot==null||c.formationSlot===loadout.formationSlot));
      if (!chosen || (loadout.kit && loadout.kit !== chosen.kit)) return false;
      loadout = chosen;
    }
    if(!a.deploymentRoster&&(a.unitReadyAt?.[loadout?.unit??a.unitId]||0)>this.time)return false;
    if(!formationEligibility(this.data,[loadout||{unit:a.unitId,kit:a.kit}],this.match.factionRules,a.team).available.length)return false;
    spawnId??=a.bot?this.randomDeployment(a):"base";
    const point = resolveDeployment(this.map,this.points,a.team,spawnId);
    if (!point) return false;
    const map = point
      ? {
          ...this.map,
          spawns: this.map.spawns.map((s, t) =>
            t === a.team ? { ...point, angle: s.angle } : s,
          ),
        }
      : this.map;
    let spawn;
    try {
      spawn = teamSpawn(map, a.team, this.actors.size, [
        ...this.actors.values(),
      ]);
    } catch {
      return false;
    }
    const stats = {
      kills: a.kills,
      score: a.score,
      hqGaugeRemainder: a.hqGaugeRemainder||0,
      deaths: a.deaths,
      assists: a.assists || 0,
      damageDealt: a.damageDealt,
      name: a.name,
    };
    this.equip(a, loadout);
    Object.assign(a, stats, spawn, {
      spawnX: spawn.x,
      spawnY: spawn.y,
      awaitingSortie: false,
      spawnProtectedUntil: this.time + 3,
      deployedAt:this.time,deployRemaining:null,deploymentChoice:null,
    });
    if(this.match.phase==="active"){a.entryHeight=ENTRY_STYLES.slide.redeployHeight;a.entryStartedAt=this.time;a.entryAnimationStart=this.time;a.entryLandedAt=null;Object.assign(a,entryPose(a,0));a.spawnProtectedUntil=this.time+5;}
    return true;
  }
  equip(a, value) {
    const deploymentRoster = a.deploymentRoster || (Array.isArray(value?.formation) ? formationLoadouts(this.data, value) : null);
    const unitReadyAt=a.unitReadyAt||{};
    const deploymentSlot=Number.isInteger(value?.formationSlot)?value.formationSlot:Math.max(0,deploymentRoster?.findIndex(c=>c.unit===value?.unit&&c.kit===value?.kit)??0);
    const config = normalizeLoadout(this.data, value);
    const team = a.team;
    const fresh = this.add(a.id, a.bot, a.spawnX, a.spawnY, config.unit);
    const data = unitData(this.data, {unitId:config.unit,kit:config.kit});
    Object.assign(a, fresh, {
      team,
      deploymentRoster,unitReadyAt,deploymentSlot,
      kit: config.kit,
      shield:data.unit.shield?.hp||0,
      formSelections:{},sharedWeaponState:{},
      ammo:data.weapons.map((w,s)=>weaponTuning(data,s).magazine),weaponHeat:data.weapons.map(()=>0),weaponHeatLocked:data.weapons.map(()=>false),lastShot:data.weapons.map(()=>-10),
      primarySlot: kitSlot(data, config.kit),
      secondaryEnabled: config.secondary,
      secondarySlot:secondarySlots(data,config.kit)[0]??2,
    });
    a.slot = a.primarySlot;
    a.input.slot = a.slot;
    this.actors.set(a.id, a);
    return a;
  }
  input(id, value) {
    const a = this.actors.get(id);
    if (a && a.hp > 0 && !a.entryActive) {
      if(value.boost===true&&!a.input.boost){if(this.time-(a.lastBoostTap??-Infinity)<=.3)a.evasionPending=true;a.lastBoostTap=this.time;}
      if(a.stun){a.input=cleanInput({x:value.x,y:value.y,aim:value.aim,boost:value.boost,slot:a.slot});return;}
      if(a.attack?.clashFinish){a.input=cleanInput({x:value.x,y:value.y,boost:value.boost,slot:a.slot,aim:a.attack.angle});return;}
      if(a.clash){if(value.fire===true&&!a.input.fire)a.clashTapCount=(a.clashTapCount||0)+1;a.input.fire=value.fire===true;return;}
      const data = unitData(this.data, a);
      const next = cleanInput(value);
      if (!mainSlots(data,a.kit).includes(next.slot)) next.slot = a.primarySlot ?? 0;
      if(!mainSlots(data,a.kit).length)next.fire=false;
      if(next.system&&!a.input.system&&data.unit.vehicleController?.type==='ship')a.shipAimPending=true;
      if(next.fire&&!a.input.fire)a.firePressPending=true;
      if(a.input.fire && !next.fire)a.chargeReleasePending=true;
      if (
        next.fire &&
        !a.input.fire &&
        a.hp > 0 &&
        next.slot > 0 &&
        (a.en < (data.weapons[next.slot].energyCost || 0) ||
          (!data.weapons[next.slot].infiniteAmmo && a.ammo[next.slot] === 0))
      )
        this.event("dryFire", { actor: a.id, x: a.x, y: a.y });
      if (
        next.fire && !a.input.fire && next.slot > 0 &&
        next.slot === a.slot && !a.reload &&
        weaponTuning(data, next.slot).magazine > 0 &&
        !data.weapons[next.slot].infiniteAmmo && a.ammo[next.slot] === 0
      ) a.reloadPending = true;
      if(next.flight&&!a.input.flight)a.flightPending=true;
      if(next.transform&&!a.input.transform)a.transformPending=true;
      if(next.cycleSecondary&&!a.input.cycleSecondary)a.secondarySwitchPending=true;
      // Tackle is activated exclusively through the selected secondary slot.
      if (next.secondary && !a.input.secondary) a.secondaryPending = true;
      if (!isMeleeSlot(data,next.slot) || next.slot!==a.attack?.slot || next.guard) a.meleeBuffered = false;
      if (
        next.fire &&
        !a.input.fire &&
        (data.weapons[next.slot]?.combos?.length||0) > 1 &&
        meleeAction(data,a) &&
        !a.attack.skill && next.slot===a.attack.slot &&
        a.attack.comboIndex < data.weapons[a.attack.slot].combos.length - 1 &&
        this.time - a.clipStart >= (a.attack.hitStart ?? 0.2)
      )
        a.meleeBuffered = true;
      a.input = next;
      if (a.input.reload) a.reloadPending = true;
    }
  }
  event(type, extra) {
    const actor=this.actors.get(extra.actor??extra.target);
    this.events.push({ id: ++this.serial, type, t: this.time, elevation:actor?.elevation??(waterAt(this.map,extra)?-15:1), ...extra });
  }
  enemy(a, b) {
    return a.id !== b.id && a.team !== b.team;
  }
  clip(a, clip) {
    if (a.clip !== clip) {
      a.clip = clip;
      a.clipStart = this.time;
      a.clipOnce = false;
      a.animationEnd = 0;
    }
  }
  damage(target, owner, weapon, angle, contact = null) {
    if (!this.hittable(target) || this.time < (target.spawnProtectedUntil || 0)) return;
    const wasAlive=target.hp>0;
    const counterGuard=weapon.type==='melee'&&!weapon.actionWeapon&&!owner?.attack?.skill&&counterStance(unitData(this.data,target),target);
    const attackerData = unitData(this.data, owner);
    const data = unitData(this.data, target);
    const psWasActive=phaseActive(data.unit,target);
    let damage = 0,phaseDamage=0;
    const bonus =
      attackerData.unit.attackBonuses[
        weapon.type === "melee" ? "melee" : "shooting"
      ] || 0;
    const systemBonus=systemAttackBonus(attackerData.unit,owner,weapon.type === "melee" ? "melee" : "shooting");
    const shield = weapon.trueDamage==null && target.shield>0 && (contact?.shield===true ||
      (contact==null && weapon.type==='melee' && owner && shieldRay(shieldBoxes(data,target,this.time),owner.x,owner.y,target.x,target.y)!==Infinity));
    const critical=rearCritical(target,owner,weapon,angle,shield);
    const defenses = shield ? data.unit.shield.defenses : data.unit.defenses;
    const stats =
      data.unit.balanceSource === "ProjectGreed" ? null : data.unit.duel;
    for (const [kind, amount] of Object.entries(weapon.damageComponents)) {
      const defense = defenses[kind === "meleeBeam" ? "beam" : kind === "meleeShell" ? "shell" : kind] || {};
      const melee = kind === "melee";
      let attack = 1 + (bonus+systemBonus) / 100;
      if (stats)
        attack =
          weapon.type === "melee"
            ? melee
              ? stats.cqbAtkPower / 100
              : 1
            : melee
              ? stats.cqbAtkPower / 100
              : (((kind === "shell"
                  ? stats.shellAtkPower
                  : stats.beamAtkPower) /
                  100) *
                  stats.shootAtkPower) /
                100;
      const typeDefense = stats
        ? shield
          ? stats.shield[melee ? "shieldCQBDefPower" : "shieldShootDefPower"]
          : stats[melee ? "cqbDefPower" : "shootDefPower"]
        : 0;
      const finalDefense =
        stats && target.guarding && !shield
          ? stats[
              melee
                ? "defenseModeCqbFinalDefPower"
                : "defenseModeShootFinalDefPower"
            ]
          : 0;
      const partDamage =
        Math.max(
          0,
          amount *
            attack *
            (1 - (melee && stats ? 0 : defense.percent || 0) / 100) -
            (defense.flat || 0),
        ) *
        (1 - (typeDefense || 0) / 100) *
        (1 - (finalDefense || 0) / 100);
      damage+=partDamage;phaseDamage+=partDamage*phaseRatio(data.unit,kind);
    }
    damage = weapon.trueDamage??Math.round(damage * critical * (target.guarding ? .75 : 1) * (counterGuard ? .25 : 1));
    if(!shield&&weapon.trueDamage==null)damage-=absorbPhase(data.unit,target,phaseDamage*critical*(target.guarding?.75:1)*(counterGuard?.25:1));
    if(target.opticalCloaked&&damage>data.unit.stats.hp*.015){target.opticalCloaked=false;target.cloakBrokenAt=this.time;}
    if (owner) owner.damageDealt += Math.min(Math.max(0,target.hp), damage);
    if (shield) {
      const absorbed = Math.min(target.shield, damage);
      target.shield -= absorbed;
      damage -= absorbed;
    }
    if(wasAlive && damage>0 && owner && this.enemy(owner,target)){target.assistContributors ||= {};target.assistContributors[owner.id]=true;}
    target.hp = Math.max(-data.unit.stats.hp*.25, target.hp - damage);
    if(critical>1&&!weapon.silent)this.event('critical',{actor:target.id,unitId:target.unitId,x:target.x,y:target.y-(target.elevation||0),owner:owner.id});
    if(!weapon.silent)this.event(shield ? "block" : "hit", {
      x: contact?.x ?? (weapon.type === "melee" && owner ? target.x - Math.cos(angle) * TUNING.radius : target.x),
      y: contact?.y ?? (weapon.type === "melee" && owner ? target.y - Math.sin(angle) * TUNING.radius - (target.elevation || 0) : target.y),
      angle,
      effect: weapon.hitEffect || (weapon.type === "melee" ? "Cqb_Hit_1" : null),
      target: target.id,
      owner: owner?.id,
      damage,
    });
    if (
      target.hp > 0 &&
      !shield &&
      target.stun !== "down" &&
      this.time >= target.dpProtection
    ) {
      const defense = data.unit.defenses.dp || {};
      const dp = Math.max(
        0,
        (weapon.nativePayload?.DpDamage || 0) *
          (stats && weapon.type !== "melee" ? stats.shootAtkPower / 100 : 1) *
          (1 - (defense.percent || 0) / 100) -
          (defense.flat || 0) - (target.attack?.skill ? 500 : 0),
      );
      const before = target.dp;
      const d = data.unit.duel,
        max = d?.dpMax ?? 1000,
        threshold = max * (d?.dazeThresholdRate ?? 0.75);
      target.dp = Math.min(
        max,
        target.dp +
          dp * critical * skillDpMultiplier(data.unit,target,data.weapons) * (psWasActive&&phaseDamage>0?.6:1) *
            (target.guarding && stats
              ? 1 - stats.defenseModeDpFinalDefPower / 100
              : 1) * (target.guarding ? .75 : 1) * (counterGuard ? .25 : 1),
      );
      target.dpLast = this.time;
      if (target.dp >= max || (before < threshold && target.dp >= threshold)) {
        this.freezeMotion(target);
        target.stun = target.dp >= max ? "down" : "daze";
        this.event("stun", {
          actor: target.id,
          unitId: target.unitId,
          x: target.x,
          y: target.y,
          effect: target.stun === "down" ? "Stagger_1" : "Daze_1",
        });
        target.stunUntil =
          this.time +
          (target.stun === "down"
            ? (d?.staggerDuration ?? 2) + 0.25
            : (d?.dazeDuration ?? 1) + 0.25);
        target.attack = null;
        target.meleeBuffered = false;
        target.reload = 0;
        target.secondaryReload=0;target.secondaryReloadSlot=null;
        target.switchUntil = 0;
        target.guarding = false;
        this.clip(
          target,
          target.stun === "down" ? "Common_Stagger" : "Common_Daze",
        );
        target.clipOnce = true;
      }
    }
    applyWeaponStatus(this,target,owner,weapon,shield);
    if(target.hp<=0||target.stun)target.counterStance=null;
    else if(counterGuard)this.tryMeleeCounter(target,owner);
    if (wasAlive && target.hp <= 0) {
      target.deathPending=true;target.explosionAt=this.time+(this.data.presentation.deathDelay||0);
      this.freezeMotion(target);
      this.match.gauge[target.team] = Math.max(
        0,
        this.match.gauge[target.team] - loadoutCost(this.data,target),
      );
      target.dead = TUNING.respawn;
      target.unitReadyAt??={};target.unitReadyAt[target.deploymentRoster?(target.deploymentSlot??0):target.unitId]=this.time+respawnSeconds(this.data,target);
      target.deployRemaining=null;target.deploymentChoice=null;
      target.deaths++;
      target.awaitingSortie = true;
      this.killFeed.push({
        id: ++this.serial,
        t: this.time,
        killer: owner?.name || owner?.id || "—",
        team: owner?.team,
        victim: target.name || target.id,
        victimTeam: target.team,
        icon: weapon.icon,
      });
      this.killFeed = this.killFeed.slice(-8);
      target.attack = null;
      target.meleeBuffered = false;
      target.lock = null;
      target.reload = 0;
        target.secondaryReload=0;target.secondaryReloadSlot=null;
      target.guarding = false;
      this.clip(target, "Common_Dead");
      if (owner) {
        owner.kills++;
        owner.score = (owner.score || 0) + loadoutCost(this.data,target);
        this.event("kill", {
          actor: owner.id,
          victim: target.id,
          points: loadoutCost(this.data,target),
          x: owner.x,
          y: owner.y,
        });
      }
      for(const id of Object.keys(target.assistContributors||{})){
        const helper=this.actors.get(id);if(!helper||helper===owner||!this.enemy(helper,target))continue;
        const points=loadoutCost(this.data,target)/2;helper.assists=(helper.assists||0)+1;helper.score=(helper.score||0)+points;
        this.event("assist",{actor:id,victim:target.id,points,x:helper.x,y:helper.y});
      }
      target.assistContributors={};
      target.moving = false;

    }
    if(target.deathPending && target.hp<=-data.unit.stats.hp*.25)this.explode(target);
  }
  hittable(a){return !a.entryActive&&(a.hp>0 || (a.deathPending&&!a.exploded));}
  explode(a){
    if(a.exploded)return;
    a.exploded=true;a.explosionAt=this.time;
    this.event("destroy",{unitId:a.unitId,actor:a.id,x:a.x,y:a.y,entryOffsetX:a.entryOffsetX||0,entryOffsetY:a.entryOffsetY||0,angle:a.angle,immediate:true});
  }
  damageBuilding(building, owner, weapon, factor = 1, contact = null) {
    if(arguments[0]?.indestructible||!buildingAcceptsWeapon(building,weapon,owner?.team))return;
    if (!building?.id || building.hp <= 0) return;
    const bonus =
      unitData(this.data, owner).unit.attackBonuses[
        weapon.type === "melee" ? "melee" : "shooting"
      ] || 0;
    const amount =
      Object.values(weapon.damageComponents).reduce((sum, v) => sum + v, 0) *
      (1 + (bonus+systemAttackBonus(unitData(this.data,owner).unit,owner,weapon.type === "melee" ? "melee" : "shooting")) / 100) *
      factor;
    if (weapon.type === "melee" || building.headquarters) {
      const point = contact || nearestBuildingPoint(building, owner.x, owner.y);
      this.event("hit", { ...point, angle: contact?.angle ?? owner.angle, owner: owner.id, unitId: owner.unitId, damage: Math.round(amount), effect: weapon.hitEffect || (weapon.type === "melee" ? "Cqb_Hit_1" : "MG_Hit_1") });
    }
    if(building.headquarters){
      const removed=Math.min(this.match.gauge[building.owner],Math.max(0,amount/500));
      this.match.gauge[building.owner]-=removed;
      owner.hqGaugeRemainder=(owner.hqGaugeRemainder||0)+removed;
      const points=Math.floor((owner.hqGaugeRemainder+1e-8)/100)*100;
      if(points>0){owner.hqGaugeRemainder=Math.max(0,owner.hqGaugeRemainder-points);owner.score=(owner.score||0)+points*2;this.event('hqScore',{actor:owner.id,points:points*2,x:owner.x,y:owner.y});}
      return;
    }
    building.hp = Math.max(0, building.hp - Math.round(amount));
    if (!building.hp) {
      this.navigationVersion = (this.navigationVersion || 0) + 1;
      this.event(building.material==="tree"?"treeDestroyed":"buildingDestroyed", {
        x: building.x,
        y: building.y,
        angle: 0,
        unitId: "RGM_79",
      });
    }
  }
  updateMissileLock(a,weapon,input,dt,secondary=false){
    const progress=secondary?"secondaryLockProgress":"missileLockProgress",targetKey=secondary?"secondaryLockTarget":"missileLockTarget";
    if(secondary&&a.secondaryLockSlot!==a.secondarySlot){a[progress]=0;a[targetKey]=null;a.secondaryLockSlot=a.secondarySlot;}
    if(!weapon.lockSeconds||a.guarding||(secondary?a.secondaryReload:a.reload)||(!secondary&&a.switchUntil)||a.hp<=0||a.stun){a[targetKey]=null;a[progress]=0;return;}
    const locked=this.actors.get(a.lock)||this.predictionTargets?.get(a.lock);
    const point=locked||{x:input.aimX??a.x+Math.cos(input.aim)*700,y:input.aimY??a.y+Math.sin(input.aim)*700};
    const radius=110/(input.aimZoom||.5);
    const valid=b=>this.enemy(a,b)&&!b.opticalCloaked&&b.hp>0&&(a.bot?distance(a,b)<=weapon.tuning.range:true)&&distance(point,b)<=radius&&(a.bot||inLockView(a,b,{x:input.viewX,y:input.viewY}))&&mapRayHit(this.map,a.x,a.y,b.x,b.y)===Infinity;
    const target=locked&&valid(locked)?locked:[...this.actors.values(),...(this.predictionTargets?.values()||[])].filter(valid).sort((b,c)=>distance(point,b)-distance(point,c))[0];
    if(!target){a[targetKey]=null;a[progress]=0;return;}
    if(a[targetKey]!==target.id)a[progress]=0;
    a[targetKey]=target.id;
    const before=a[progress]||0;
    a[progress]=Math.min(1,before+dt/weapon.lockSeconds);
    if(before<1&&a[progress]>=1&&a.ammo[unitData(this.data,a).weapons.indexOf(weapon)]>0)this.event("missileLockReady",{actor:a.id,unitId:a.unitId,x:a.x,y:a.y});
  }
  emit(a, slot, secondary = false, followup = false) {
    a.spawnProtectedUntil = 0;
    const data = unitData(this.data, a);
    const w =
        !secondary && a.attack?.skill && slot === 0 ? data.skills[0] : data.weapons[slot],
      t = weaponTuning(data, slot);
    if(w?.shieldLocked||w?.mortar&&(this.map?.environment==='space'||!a.artillery))return;
    if (!isMeleeSlot(data,slot) && !(a.attack?.skill && !secondary)) {
      if(!w.infiniteAmmo&&a.ammo[slot]<=0)return;
      const cycleIndex=secondary?(w.burst?.count||1)-a.secondaryRemaining:followup?(w.volley?.count||1)-a.primaryRemaining:0;
      a[secondary?'secondaryBarrel':'primaryBarrel']=w.mortar?.schedule?.[a.artillery?.index]?.barrel??w.fireCycle?.[cycleIndex]?.barrel??((a[secondary?'secondaryBarrel':'primaryBarrel']||0)+1);
      (a.shotBarrels??=[])[slot]=a[secondary?'secondaryBarrel':'primaryBarrel'];
      if(data.unit.vehicleController?.type==='ship')schedulePrimary(a,w,slot,t,this.time,secondary,followup);
      if(!shipCanFire(data.unit,a,w,slot))return;
      if (w.energyMode === "heat" || w.energyCost>0) {
        if (a.weaponHeatLocked[slot] || a.en < w.energyCost) return;
        a.en -= w.energyCost;
        a.lastEnergyUse = this.time;
      }
      if (!w.infiniteAmmo) a.ammo[slot]--;
      if (w.heat) {
        a.weaponHeat[slot] = Math.min(100, a.weaponHeat[slot] + ((secondary?a.secondaryChargeMultiplier>1:a.attack?.chargeMultiplier>1)?(w.heat.fullCharge??w.heat.perShot):w.heat.perShot));
        a.weaponHeatLocked[slot] = a.weaponHeat[slot] >= 100;
      }
      a.firePoseStart??=[];
      if(!w.continuousFirePose||this.time-(a.lastShot[slot]??-Infinity)>(w.shotHold??2)||a.firePoseStart[slot]==null)a.firePoseStart[slot]=this.time;
      a.lastShot[slot] = this.time;
      if(data.unit.vehicleController?.type!=='ship')schedulePrimary(a,w,slot,t,this.time,secondary,followup);

    }
    if(secondary&&w.type!=="melee"&&!w.projectile?.tether&&!w.mortar&&w.clip&&data.animations[w.clip]){
      a.secondaryClip=(w.continuousFirePose?w.clip:w.shotClips?.[a.secondaryBarrel])||w.clip;a.secondaryClipStart=(w.continuousFirePose?a.firePoseStart[slot]:this.time)-(w.throwRelease||0);a.secondaryClipUntil=this.time+(w.shotHold??2)+.12;
    }
    const muzzle = this.muzzle?.(a, slot) || (data.unit.vehicleController?muzzlePosition(data,a,slot,this.time):null) || {
      x: a.x + Math.cos(a.angle) * 38,
      y: a.y + Math.sin(a.angle) * 38,
    };
    this.event("fire", {
      actor: a.id,
      unitId: a.unitId,
      skill: !secondary && !!a.attack?.skill,
      comboIndex: a.attack?.comboIndex,
      counter:!!a.attack?.counter,
      kit:a.kit,
      slot,
      x: isMeleeSlot(data,slot) || a.attack?.skill && !secondary ? a.x : muzzle.x,
      y: isMeleeSlot(data,slot) || a.attack?.skill && !secondary ? a.y : muzzle.y,
      angle: vehicleFireAngle(data.unit,a,w,slot),
      secondary,
      barrel: a.secondaryBarrel ?? a.ammo[slot],
      primaryBarrel:a.shotBarrels?.[slot]??a.primaryBarrel,
    });
    if (isMeleeSlot(data,slot) || a.attack?.skill && !secondary) return;
    if(w.flame){const p=this.projectilePool.acquire();p.id=++this.serial;p.owner=a.id;p.unitId=a.unitId;p.kit=a.kit;p.slot=slot;p.team=a.team;p.x=muzzle.x;p.y=muzzle.y;p.angle=a.angle;p.speed=0;p.life=w.flame.duration;p.t=this.time;p.flame=true;p.elevation=a.elevation;p.pulses=0;p.hits={};this.projectiles.push(p);return;}
    const full=(secondary?a.secondaryChargeMultiplier>1:a.attack?.chargeMultiplier>1);
    const shotSpeed=full?(w.fullCharge?.speed??t.speed*(w.chargeSeconds?1.25:1)):t.speed;
    const guidanceTarget=w.projectile?.homingTurnRate ? (secondary?(a.secondaryLockProgress>=1?a.secondaryLockTarget:null):followup?a.primaryGuidanceTarget:a.attack?.guidanceTarget)||null : null;
    const spread=shotSpreadDegrees(w,{full,scoped:!!a.input.scoped&&slot===a.slot,guided:!!guidanceTarget})*Math.PI/180;
    let shotAngle=vehicleFireAngle(data.unit,a,w,slot)+(seededUnit(this.serial+1)*2-1)*spread;
    let groundTarget=null,flightTime=null;
    if(w.projectile?.groundTarget){
      const input=a.input, target=this.actors.get(a.lock);
      const aimX=Number.isFinite(input.aimX)?input.aimX:target?.x??(muzzle.x+Math.cos(a.angle)*t.range);
      const aimY=Number.isFinite(input.aimY)?input.aimY:target?.y??(muzzle.y+Math.sin(a.angle)*t.range);
      let dx=aimX-muzzle.x,dy=aimY-muzzle.y;
      const length=Math.hypot(dx,dy),limit=Math.min(1,t.range/Math.max(1,length));
      const offset=shotAngle-a.angle,c=Math.cos(offset),s=Math.sin(offset);
      groundTarget={x:muzzle.x+(dx*c-dy*s)*limit,y:muzzle.y+(dx*s+dy*c)*limit};
      shotAngle=Math.atan2(groundTarget.y-muzzle.y,groundTarget.x-muzzle.x);
      flightTime=Math.max(.001,Math.hypot(groundTarget.x-muzzle.x,groundTarget.y-muzzle.y)/shotSpeed);
    }
    // Use the same animated attachment transform as the renderer for emission.
    const firstProjectile=this.projectiles.length;
    for(let pellet=0;pellet<(w.pellets||1);pellet++){
      const p=this.projectilePool.acquire();p.id=++this.serial;p.owner=a.id;p.team=a.team;p.target=guidanceTarget;p.unitId=a.unitId;
      p.transformed=!!a.transformed;p.kit=a.kit;p.elevation=a.elevation||0;p.initialElevation=a.elevation||0;
      p.chargeMultiplier=secondary?(a.secondaryChargeMultiplier||1):a.attack?.chargeMultiplier||1;p.slot=slot;p.x=muzzle.x;p.y=muzzle.y;
      p.angle=shotAngle+(w.pellets>1?((pellet/(w.pellets-1)-.5)*(w.projectile.spreadDegrees||24)*Math.PI)/180:0);
      p.hp=w.category==='missile'?(w.projectile.hp??100):undefined;p.groundTarget=groundTarget;p.flightRemaining=flightTime;
      p.life=full&&w.fullCharge?w.fullCharge.lifetime:w.explicitLifetime?t.lifetime:(t.lifetime??t.range/t.speed)*(w.projectile?.tether?1:w.id==='ZN_MS_09_ChestBeam'?1:1.25)*(w.category==='cannon'?1.25:1);
      p.t=this.time;p.speed=shotSpeed*(1+(seededUnit(this.serial+7919)*2-1)*(w.projectile?.speedVariation||0));this.projectiles.push(p);
    }
    if(w.airBomb)for(let j=firstProjectile;j<this.projectiles.length;j++)Object.assign(this.projectiles[j],bombRelease(a,muzzle,w.airBomb.gravity));
    if(w.mine)for(let j=firstProjectile;j<this.projectiles.length;j++)Object.assign(this.projectiles[j],{mine:true,x:a.x,y:a.y,speed:0,elevation:0,initialElevation:0,groundTarget:null});
    if(w.mortar&&a.artillery){const job=a.artillery,spec=w.mortar;
      for(let j=firstProjectile;j<this.projectiles.length;j++){const p=this.projectiles[j];
       const offset=mortarOffset(p.id,spec.radius);
       const x=Math.max(0,Math.min(this.map?.width??10000,job.x+offset.x)),y=Math.max(0,Math.min(this.map?.height??10000,job.y+offset.y));
       Object.assign(p,{artillery:true,x,y,groundTarget:{x,y},flightRemaining:spec.delay,life:spec.delay+.1,speed:0,angle:Math.PI/2,elevation:0,initialElevation:0});
      }
    }
    if(!secondary&&!followup&&w.volley?.interval===0){
      while(a.primaryRemaining&&a.primaryNext<=this.time+1e-8){
        this.emit(a,slot,false,true);a.primaryRemaining--;
        const index=w.volley.count-a.primaryRemaining;
        a.primaryNext+=w.volley.schedule?(w.volley.schedule[index]?.time??0)-(w.volley.schedule[index-1]?.time??0):w.volley.interval;
      }
    }
  }
  interceptProjectile(p, damage) {
    if (p.life <= 0 || !(p.hp > 0)) return;
    p.hp = Math.max(0,p.hp-damage);
    if(p.hp === 0) {
      p.life=0;p.intercepted=true;
      this.event("hit",{x:p.x,y:p.y,elevation:p.elevation,angle:p.angle,unitId:p.unitId,effect:unitData(this.data,p).weapons[p.slot].hitEffect,damage:0});
    }
  }
  tryMeleeCounter(a,target) { return tryMeleeCounter(this,a,target); }
  finishTackle(a) {
    const unit = unitData(this.data, a).unit;
    a.heat = unit.boostCapacity ?? 100;
    a.overheated = true;
    a.boostCooldown = TUNING.boostCooldown;
    a.boosting=a.moving=false;
    a.walkSpeed=0;
    a.restPoseUntil=this.time+1.35;
  }
  freezeMotion(a, preserve = true) {
    const velocity=preserve?(a.disabledMotion||{x:a.vx||0,y:a.vy||0}):null;
    if (a.attack?.skill) this.finishTackle(a);
    a.disabledMotion = velocity;
    if(velocity){a.vx=a.moveVX=velocity.x;a.vy=a.moveVY=velocity.y;a.moving=a.boosting=false;a.walkSpeed=0;}else this.moveDisabled(a);
    a.input = cleanInput({ slot: a.slot, aim: a.angle });
    a.input.slot = a.slot;
    a.secondarySwitchPending = a.transformPending = a.firePressPending = a.reloadPending = a.skillPending = a.secondaryPending = false;
    a.primaryRemaining = a.secondaryRemaining = 0;
  }
  moveDisabled(a, dt = 0) {
    if(dt>0&&a.disabledMotion&&!a.exploded){
      const v=a.disabledMotion,tau=.45*(this.map?.environment==="space"?2:1)*inertiaMultiplier(unitData(this.data,a).unit,a,this.map?.environment==="space"),decay=Math.exp(-dt/tau),travel=tau*(1-decay);
      a.x=clamp(a.x+v.x*travel,50,this.width-50);a.y=clamp(a.y+v.y*travel,50,this.height-50);
      const intendedX=a.x,intendedY=a.y;if(this.map?.environment==='space'||!noMovementCollision(unitData(this.data,a).unit,a))resolveMapCollision(this.map,a,TUNING.radius);
      v.x=Math.abs(a.x-intendedX)>.01?0:v.x*decay;v.y=Math.abs(a.y-intendedY)>.01?0:v.y*decay;
      if(Math.hypot(v.x,v.y)<.5)v.x=v.y=0;
      a.vx=a.moveVX=v.x;a.vy=a.moveVY=v.y;a.walkSpeed=0;a.moving=a.boosting=false;return;
    }
    a.vx = a.vy = a.moveVX = a.moveVY = a.walkSpeed = 0;
    a.moving = a.boosting = false;
  }
  requestReturn(isHost) {
    return !!isHost && this.match.ended && this.match.endElapsed >= 5;
  }
  finishMatch() {
    if (
      this.match.ended ||
      (this.match.remaining > 0 && this.match.gauge.every((v) => v > 0))
    )
      return;
    this.match.ended = true;
    this.match.winner =
      this.match.gauge[0] === this.match.gauge[1]
        ? null
        : this.match.gauge[0] > this.match.gauge[1]
          ? 0
          : 1;
    this.match.endElapsed = 0;
    this.match.returnRemaining = 35;
  }
  beginIntro(){
    this.match.maxGauge=Array(2).fill(initialTeamStrength(this.actors.values()));
    this.match.gauge=[...this.match.maxGauge];
    this.match.phase="selection";this.match.introElapsed=0;
  }
  stepIntro(dt){
    const previous=this.match.introElapsed;
    const t=this.match.introElapsed=previous+dt;
    if(previous<10&&t>=10){
      for(const a of [...this.actors.values()])if(a.hp<=0)this.deploy(a.id,a.deploymentRoster?.[0]||{unit:a.unitId,kit:a.kit});
    }
    this.match.phase=t<10?"selection":t<11?"blackout":t<11+ENTRY_STYLES.slide.duration?"drop":t<14?"landing":t<16.5?"start":"active";
    if(t>=16.5)this.match.actionStartedAt=this.time;
    this.events=this.events.filter(e=>this.time-e.t<.6);
    for(const a of this.actors.values()){
      this.freezeMotion(a,false);a.entryHeight=ENTRY_STYLES.slide.height;a.attack=null;a.charging=false;a.chargeElapsed=0;
      a.entryAnimationStart=this.time-(t-11);
      Object.assign(a,entryPose(a,t-11));
      if(previous<11+ENTRY_STYLES.slide.duration&&t>=11+ENTRY_STYLES.slide.duration&&a.hp>0){a.entryLandedAt=this.time;const data=unitData(this.data,a);if(data.unit.vehicleController?.type==='aircraft'){a.elevation=data.unit.vehicleController.flightHeight;a.flying=true;}else this.event("landing",{actor:a.id,unitId:a.unitId,x:a.x,y:a.y});}
      if(t>=16.5){a.spawnProtectedUntil=this.time+3;a.input=cleanInput({slot:a.slot});}
    }
  }
  step(dt) {
    this.aiPathBudget=4;
    if (this.match.ended) {
      this.match.endElapsed = (this.match.endElapsed || 0) + dt;
      this.match.returnRemaining = Math.max(
        0,
        (this.match.returnRemaining ?? 35) - dt,
      );
      return;
    }
    this.time += dt;
    if(this.match.phase&&this.match.phase!=="active"){this.stepIntro(dt);return;}
    this.match.remaining = Math.max(0, this.match.remaining - dt);
    this.finishMatch();
    if (this.match.ended) return;
    this.events = this.events.filter((e) => this.time - e.t < 0.6);
    updateClashes(this);
    for (const p of this.points) {
      let team = null, contested = false;
      for (const actor of this.actors.values()) {
        if (actor.hp <= 0 || actor.entryActive || distance(actor, p) >= p.radius) continue;
        if (team !== null && team !== actor.team) { contested = true; break; }
        team = actor.team;
      }
      if (team === null) {
        p.progress =
          p.owner == null
            ? Math.max(0, p.progress - dt / 24)
            : Math.min(1, p.progress + dt / 24);
        if (!p.progress) p.capturing = null;
        continue;
      }
      if (contested) continue;
      if (p.owner === team) {
        p.progress = Math.min(1, p.progress + dt / 8);
        continue;
      }
      if (p.owner != null) {
        p.progress = Math.max(0, p.progress - dt / 8);
        if (!p.progress) {
          p.owner = null;
          p.capturing = team;
        }
        continue;
      }
      if (p.capturing !== team) {
        p.progress = Math.max(0, p.progress - dt / 8);
        if (!p.progress) p.capturing = team;
      } else p.progress = Math.min(1, p.progress + dt / 8);
      if (p.progress >= 1) {
        for (const actor of this.actors.values()) {
          if (actor.hp > 0 && actor.team === team && distance(actor, p) < p.radius) {
            actor.score += 200;
            this.event("capture", {actor: actor.id, point: p.id, points: 200});
          }
        }
        p.owner = team;
        p.progress = 1;
        p.capturing = null;
      }
    }
    for (const a of this.actors.values()) {
      const data = unitData(this.data, a);
      a.inSpace=this.map?.environment==="space";a.tankMovement=isTankUnit(data.unit);a.hoverMovement=isHoverUnit(data.unit);
      if (a.hp <= 0) {
        a.artillery=null;
        if(a.clash){a.x=a.clash.x;a.y=a.clash.y;a.angle=a.clash.angle;a.vx=a.vy=a.moveVX=a.moveVY=0;a.moving=a.boosting=false;continue;}
      updateBurn(this,a,data,dt);
      updateCloak(data.unit,a,this.time,dt,!a.clientControlled||!!this.localPilotId);
      updateAbilities(this,a,data,dt,false);
        if(a.deathPending&&!a.exploded&&this.time>=a.explosionAt)this.explode(a);
        a.secondaryCharging=false;a.secondaryChargeElapsed=0;a.secondaryLockProgress=0;a.secondaryLockTarget=null;a.charging=false;a.chargeElapsed=0;a.missileLockProgress=0;a.missileLockTarget=null;
        if(!a.clientControlled||this.localPilotId)advanceHeight(this.map,a,dt);
        if (a.dead > 0) {if(!a.clientControlled||this.localPilotId)this.moveDisabled(a, Math.min(dt, a.dead));}
        else {
          a.vx = a.vy = 0;
          a.moving = a.boosting = false;
        }
        a.dead = Math.max(0, a.dead - dt);
        if(this.map&&!a.bot){
          if(this.training&&a.awaitingSortie){a.deployRemaining=null;continue;}
          const options=this.deployOptions(a);
          if(a.dead>0||!options.length)a.deployRemaining=null;
          else {
            a.deployRemaining=Math.max(0,(a.deployRemaining??30)-dt);
            if(a.deployRemaining<=0){
              const choice=options.find(c=>c.unit===a.deploymentChoice?.unit&&c.kit===a.deploymentChoice?.kit&&(a.deploymentChoice.formationSlot==null||c.formationSlot===a.deploymentChoice.formationSlot))||options[0];
              const point=a.deploymentChoice?.spawnId;
              const spawn=point&&resolveDeployment(this.map,this.points,a.team,point)?point:"base";
              this.deploy(a.id,choice,spawn);
            }
          }
          continue;
        }
        if (this.map && a.bot && a.dead <= 0) {
          const choices=this.deployOptions(a);if(choices.length)this.deploy(a.id,choices.find(c=>c.formationSlot===a.deploymentSlot)||choices[0]);
          continue;
        }
        if (a.dead <= 0 && this.deployOptions(a).length) {
          const kills = a.kills,
            score = a.score,
            hqGaugeRemainder = a.hqGaugeRemainder||0,
            team = a.team,
            secondaryEnabled = a.secondaryEnabled,
            kit = a.kit,
            primarySlot = a.primarySlot;
          Object.assign(a, this.add(a.id, a.bot, a.spawnX, a.spawnY, a.unitId));
          a.kills = kills;
          a.score = score;
          a.hqGaugeRemainder = hqGaugeRemainder;
          a.spawnProtectedUntil = this.time + 3;
          a.secondaryEnabled = secondaryEnabled;
          a.kit = kit;
          a.primarySlot = primarySlot;
          a.slot = primarySlot;
          a.input.slot = primarySlot;
          a.team = team;
          if (this.map) a.angle = this.map.spawns[team].angle;
          this.actors.set(a.id, a);
        }
        continue;
      }
      if(a.entryStartedAt!=null){
        Object.assign(a,entryPose(a,this.time-a.entryStartedAt));
        if(a.entryActive){this.freezeMotion(a,false);a.input=cleanInput({slot:a.slot});a.attack=null;continue;}
        a.entryLandedAt=this.time;a.entryStartedAt=null;a.spawnProtectedUntil=this.time+3;
        if(data.unit.vehicleController?.type==='aircraft'){a.elevation=data.unit.vehicleController.flightHeight;a.flying=true;}else this.event("landing",{actor:a.id,unitId:a.unitId,x:a.x,y:a.y});
      }
      if(a.clash){a.x=a.clash.x;a.y=a.clash.y;a.angle=a.clash.angle;a.vx=a.vy=a.moveVX=a.moveVY=0;a.moving=a.boosting=false;continue;}
      updateBurn(this,a,data,dt);
      updateCloak(data.unit,a,this.time,dt,!a.clientControlled||!!this.localPilotId);
      updateAbilities(this,a,data,dt,!a.clientControlled||!!this.localPilotId);
      if(a.hp<=0)continue;
      if(data.unit.vehicleController?.type==='aircraft')a.flying=true;
      if ((!a.clientControlled||this.localPilotId||!a.stun)&&advanceHeight(this.map,a,dt,data.unit.vehicleController?.flightHeight||flightAbility(data.unit)?.height||30)) {
        a.restPoseUntil=this.time+1.35;
        this.event("landing", {
          x: a.x,
          y: a.y,
          actor: a.id,
          unitId: a.unitId,
        });
      }
      if(!a.clientControlled||this.localPilotId){
        if(a.evasionPending){a.evasionPending=false;startEvasion(this,a,data,a.input);}
        if(advanceEvasion(this,a,data,dt))continue;
      }
      if(a.stun&&this.time>=a.stunUntil)recoverStun(this,a,data);
      if (a.stun) {
        a.artillery=null;
        a.secondaryCharging=false;a.secondaryChargeElapsed=0;a.secondaryLockProgress=0;a.secondaryLockTarget=null;a.firePressPending=false;a.charging=false;a.chargeElapsed=0;a.chargeReleasePending=false;a.missileLockProgress=0;a.missileLockTarget=null;
        a.primaryRemaining = 0;
        a.skillPending = false;
        a.secondaryRemaining = 0;
        a.secondaryPending = false;
        if(!a.clientControlled||this.localPilotId){
          this.moveDisabled(a, dt);
          // Stagger stops thrust, not cooling. The local pilot owns network heat.
          const recovery=a.overheated
            ? (data.unit.duel?.boostOverHeatRecoverSpeed ?? 35)
            : (data.unit.duel?.boostRecoverSpeed ?? 25);
          a.heat=clamp(a.heat-recovery*(a.burnUntil>this.time?.25:1)*dt,0,data.unit.boostCapacity??100);
          if(a.heat<=0)a.overheated=false;
        }
        a.guarding = false;
        continue;
      }
      if (this.time - a.dpLast >= (data.unit.duel?.dpRecoveryDelay ?? 3))
        a.dp = Math.max(
          0,
          a.dp - (data.unit.duel?.dpRecoverySpeed ?? 500) * dt,
        );
      a.disabledMotion = null;
      if(a.clientControlled && !this.localPilotId) continue;
      if (a.bot) {
        // Crowd AI decides at 20 Hz; movement, projectiles, heat and hit checks stay 60 Hz.
        // Active melee keeps full-rate combo/guard decisions. Phase offsets spread work.
        const tick=Math.floor((this.time+(a.aiStyle?.phase||0))*20);
        if(this.actors.size<24||a.attack||a.aiDecisionTick!==tick){
          this.input(a.id, botInput(this, a, data));a.aiDecisionTick=tick;
        }
      }
      const i = a.input;
      if(a.attack?.clashFinish){i.aim=a.attack.angle;i.fire=i.secondary=i.skill=i.guard=false;}
      if(a.counterStance&&(i.slot!==a.counterStance.slot||a.stun||a.hp<=0))a.counterStance=null;
      a.scoped=!!i.scoped&&isSniper(data.weapons[a.slot])&&!a.stun&&a.hp>0;
      if(updateArtillery(this,a,data,dt))continue;
      a.cooldown = Math.max(0, a.cooldown - dt);
      for (let slot = 0; slot < data.weapons.length; slot++) {
        const heat = data.weapons[slot].heat;
        if (!heat) continue;
        a.weaponHeat[slot] = Math.max(
          0,
          a.weaponHeat[slot] -
            (a.weaponHeatLocked[slot] ? heat.overheatRecovery : heat.recovery) *
              dt,
        );
        if (a.weaponHeat[slot] === 0) a.weaponHeatLocked[slot] = false;
      }
      if(a.secondaryReload>0){
        a.secondaryReload=Math.max(0,a.secondaryReload-dt);
        if(!a.secondaryReload){const slot=a.secondaryReloadSlot;a.ammo[slot]=weaponTuning(data,slot).magazine;a.secondaryReloadSlot=null;this.event('reloadEnd',{actor:a.id,unitId:a.unitId,x:a.x,y:a.y,slot});}
      }
      if (a.reload > 0) {
        a.reload = Math.max(0, a.reload - dt);
        if (!a.reload) {
          a.ammo[a.reloadSlot] = weaponTuning(data, a.reloadSlot).magazine;
          if (a.reloadSlot === 2 && data.weapons[2].duel) a.spareMagazines--;
          this.event("reloadEnd", {
            actor: a.id,
            unitId: a.unitId,
            x: a.x,
            y: a.y,
            slot: a.reloadSlot,
          });
          a.reloadSlot = null;
        }
      }
      if (a.switchUntil && this.time >= a.switchUntil) {
        a.switchUntil = 0;
      }
      if (!a.attack && !a.switchUntil && a.slot !== i.slot) {
        a.lastShot[a.slot] = -10;
        a.switchStart = this.time;
        a.idleSuppressedUntil=this.time+1;
        if(data.weapons[i.slot].switchAnimation!==false)this.event(isMeleeSlot(data,i.slot) ? "switchMelee" : "switchRanged", {
          actor: a.id,
          x: a.x,
          y: a.y,
        });
        a.switchUntil =
          this.time + (weaponTuning(data, i.slot).switchTime ?? 0.2);
        a.switchSlot = i.slot;
        a.slot = i.slot;
        a.charging=false;a.chargeElapsed=0;a.chargeReleasePending=false;
        a.missileLockProgress=0;a.missileLockTarget=null;
        a.cooldown = Math.max(0, (a.weaponReady[a.slot] || 0) - this.time);
        a.reloadPending = false;
        a.meleeBuffered = false;
      }
      let target = this.actors.get(i.lock) || this.predictionTargets?.get(i.lock);
      if (
        !target ||
        target.hp <= 0 ||
        !this.enemy(a, target) || target.opticalCloaked ||
        (a.bot ? distance(a, target) >
          (data.weapons[a.slot].lockSeconds?data.weapons[a.slot].tuning.range:(data.unit.duel?.lockRange * data.unit.duel?.worldScale || TUNING.lockRange)) :
          !inLockView(a,target,{x:i.viewX,y:i.viewY}))
      )
        target = null;
      a.lock = target?.id || null;
      const aimOrigin =
        target && !data.unit.vehicleController && a.slot > 0 ? aimingPosition(data,a,a.slot,this.time) : a;
      const aimPoint = target ? (data.unit.vehicleController?target:lockAimPoint(data, a, target, aimOrigin)) : null;
      const aim = data.unit.vehicleController?.type==='ship'?i.aim:a.bot
        ? i.aim
        : aimPoint
          ? Math.atan2(aimPoint.y - aimOrigin.y, aimPoint.x - aimOrigin.x)
          : i.aim;
      const turn =
        (data.unit.mobility
          ? data.unit.mobility[
              a.boosting ? "boostRotateSpeed" : "moveRotateSpeed"
            ]
          : data.unit.balanceSource === "ProjectGreed"
            ? (data.unit.sourceStats.turnSpeed * 180) / Math.PI
            : a.boosting
              ? data.unit.duel?.boostRotateSpeed
              : data.unit.duel?.moveRotateSpeed) ?? 110;
      const turnStep =
        ((reducedTurnSpeed(data.unit,turn) * (a.inSpace ? 1.25 : 1) * (meleeAction(data,a) ? 0.5 : 1) * Math.PI) / 180) * dt;
      const spin=a.attack&&!a.attack.skill?activeMeleeCombo(data,a):null;
      if(spin?.spinDegrees){const t=this.time-a.clipStart,progress=x=>clamp((x-spin.spinStart)/spin.spinDuration,0,1);a.angle=wrap(a.angle+(progress(t)-progress(t-dt))*spin.spinDegrees*Math.PI/180);}
      else if(!steerVehicle(data.unit,a,i,aim,turnStep,dt,this.time))a.angle = a.attack?.skill
        ? a.attack.angle
        : wrap(a.angle + clamp(wrap(aim - a.angle), -turnStep, turnStep));
      const length = Math.hypot(i.x, i.y);
      const wasBoosting = a.boosting;
      const wasWalking = a.moving && !a.boosting;
      a.moving = length > 0;
      const d = data.unit.duel;
      if(isTankUnit(data.unit)){a.boosting=false;a.heat=0;a.overheated=false;}
      const boostConsumption=a.systemId?(systemAbility(data.unit,a)?.boostConsumptionMultiplier??1):1;
      const overboost=!!a.systemId&&!systemAbility(data.unit,a)?.selfDestruct&&["overboost","fullboost"].includes(systemAbility(data.unit,a)?.type);
      a.boostAge = a.boosting ? a.boostAge + dt : 0;
      a.boostCooldown = Math.max(0, a.boostCooldown - dt);
      const boostEdge = i.boost && !a.boostHeld;
      a.boostHeld = i.boost;
      if (!a.attack?.skill) {
      if (boostEdge && !isTankUnit(data.unit) && (data.unit.boostCapacity??100)>0 && (!a.overheated||overboost) && !a.boostCooldown) {
        a.boosting = true;
        a.boostAge = 0;
        a.heat = Math.min(
          data.unit.boostCapacity ?? 100,
          a.heat + (d?.boostFuelStartUse ?? 20)*(a.inSpace?.75:1)*boostConsumption,
        );
        this.event("boostStart", {
          actor: a.id,
          x: a.x,
          y: a.y,
          angle: a.angle,
        });
      }
      if (a.boosting && !i.boost) {
        a.boosting = false;
        a.boostCooldown = TUNING.boostCooldown;
      }
      a.heat = clamp(
        a.heat +
          (a.boosting
            ? (d?.boostFuelUsePerSecond ?? 10)*(a.inSpace?.75:1)*boostConsumption
            : a.flying&&!data.unit.vehicleController
              ? 0
              : a.overheated
              ? -(d?.boostOverHeatRecoverSpeed ?? 35)*(a.burnUntil>this.time?.25:1)
              : -(d?.boostRecoverSpeed ?? 25)*(a.burnUntil>this.time?.25:1)) *
            dt,
        0,
        data.unit.boostCapacity ?? 100,
      );
      if ((data.unit.boostCapacity??100)>0 && a.heat >= (data.unit.boostCapacity ?? 100) && !overboost) {
        a.overheated = true;
        a.boosting = false;
        a.boostCooldown = TUNING.boostCooldown;
      }
      if (a.heat <= 0) a.overheated = false;
      } else { a.boosting = true; a.moving = true; }
      a.guarding = !!i.guard && !a.attack && !a.counterStance;
      if (a.guarding) a.lastShot[1] = -10;
      if (a.primaryRemaining && (a.guarding || a.slot !== a.primaryBurstSlot))
        a.primaryRemaining = 0;
      while (a.primaryRemaining && this.time + 1e-8 >= a.primaryNext) {
        this.emit(a, a.primaryBurstSlot, false, true);
        a.primaryRemaining--;
        const burstWeapon=data.weapons[a.primaryBurstSlot];
        if(!a.primaryRemaining&&burstWeapon.burstRecovery!=null){a.weaponReady[a.primaryBurstSlot]=this.time+burstWeapon.burstRecovery;if(a.slot===a.primaryBurstSlot)a.cooldown=burstWeapon.burstRecovery;}
        const volley=data.weapons[a.primaryBurstSlot].volley,index=volley.count-a.primaryRemaining;
        a.primaryNext += volley.schedule ? (volley.schedule[index]?.time??0)-(volley.schedule[index-1]?.time??0) : volley.interval;
      }
      if(a.secondaryPending&&data.weapons[a.secondarySlot]?.utility==='phase_shift'){a.secondaryPending=false;togglePhase(data.unit,a,this.time);}
      if(a.secondaryPending&&secondaryFireBlocked(data,a,data.weapons[a.secondarySlot]))a.secondaryPending=false;
      if(a.secondaryPending&&data.weapons[a.secondarySlot]?.actionWeapon){a.secondaryPending=false;if(a.secondaryEnabled!==false)a.skillPending=true;}
      // Tackle is an equipped weapon: primary attack activates the selected slot.
      const selectedTackle=data.weapons[a.slot]?.actionWeapon;
      if(selectedTackle&&a.firePressPending){a.skillPending=true;a.firePressPending=false;}
      if(a.skillPending&&!selectedTackle&&!data.weapons[a.secondarySlot]?.actionWeapon)a.skillPending=false;
      if (a.skillPending) {
        a.skillPending = false;
        if (
          data.skills?.length &&
          !a.overheated && !a.boostCooldown &&
          !a.attack &&
          !a.guarding &&
          !a.switchUntil &&
          this.time >= (a.skillReady || 0) &&
          a.en >= (data.skills[0].energyCost || 0)
        ) {
          a.en -= data.skills[0].energyCost || 0;
          a.lastEnergyUse = this.time;
          a.skillReady =
            this.time + (data.skills[0].nativeTiming?.cooldown || 3);
          this.event("boostStart", {actor:a.id, x:a.x, y:a.y, angle:a.angle});
          a.boosting = true;
          a.boostAge = 0;
          a.heat = data.unit.boostCapacity ?? 100;
          a.overheated = true;
          const forwardSpeed = Math.max(0, a.moveVX * Math.cos(a.angle) + a.moveVY * Math.sin(a.angle));
          a.moveVX = Math.cos(a.angle) * forwardSpeed;
          a.moveVY = Math.sin(a.angle) * forwardSpeed;
          a.moving = true;
          a.clipStart = this.time;
          a.clip = data.skills[0].clip;
          a.comboIndex = 0;
          a.spawnProtectedUntil = 0;
          a.attack = {
            slot: 0,
            skill: true,
            comboIndex: 0,
            emitted: false,
            hitAt: this.time,
            endAt: this.time + 1,
            duration: 1,
            hitStart: 0,
            hitEnd: 1,
            hitIds: [],
            angle: a.angle,
            lungeEnd: 1,
            lungeDistance: 0,
          };
        }
      }
      if(a.secondarySwitchPending){
        const choices=secondarySlots(data,a.kit);a.secondarySwitchPending=false;
        if(choices.length>1){a.idleSuppressedUntil=this.time+1;a.secondarySlot=choices[(choices.indexOf(a.secondarySlot)+1)%choices.length];a.secondaryRemaining=0;a.missileLockProgress=0;a.missileLockTarget=null;a.secondaryReady=Math.max(this.time+.1,a.weaponReady[a.secondarySlot]||0);this.event('switchRanged',{actor:a.id,unitId:a.unitId,x:a.x,y:a.y});}
      }
      const availableSecondary=secondarySlots(data,a.kit);
      if(!availableSecondary.includes(a.secondarySlot))a.secondarySlot=availableSecondary[0]??2;
      const sub=a.secondarySlot??2;
      const burst = data.weapons[sub].burst || {
        count: 1,
        interval: data.weapons[sub].tuning.interval,
        cooldown: data.weapons[sub].tuning.interval,
      };
      const secondaryReloadPressed=a.secondaryPending&&a.ammo[sub]===0;
      const subWeapon=data.weapons[sub],subBlocked=secondaryFireBlocked(data,a,subWeapon);
      if(a.secondaryChargeSlot!==sub){a.secondaryCharging=false;a.secondaryChargeElapsed=0;a.secondaryChargeSlot=sub;}
      if(subWeapon.chargeSeconds){
        const available=!subBlocked&&a.secondaryEnabled!==false&&availableSecondary.includes(sub)&&!a.guarding&&!a.stun&&this.time>=a.secondaryReady&&!a.secondaryRemaining&&!a.secondaryReload&&!a.weaponHeatLocked[sub]&&a.en>=(subWeapon.energyCost||0);
        const release=available&&a.secondaryCharging&&!i.secondary;
        a.secondaryPending=release;
        if(release)a.secondaryChargeMultiplier=a.secondaryChargeElapsed>=subWeapon.chargeSeconds?1.5:1;
        if(available&&i.secondary){
          if(!a.secondaryCharging)this.event('chargeStart',{actor:a.id,unitId:a.unitId,x:a.x,y:a.y,slot:sub});
          const previous=a.secondaryChargeElapsed||0;a.secondaryCharging=true;a.secondaryChargeElapsed=Math.min(subWeapon.chargeSeconds,previous+dt);
          if(previous<subWeapon.chargeSeconds&&a.secondaryChargeElapsed>=subWeapon.chargeSeconds){a.secondaryChargeFullAt=this.time;this.event('chargeReady',{actor:a.id,unitId:a.unitId,x:a.x,y:a.y,slot:sub});}
        }else{a.secondaryCharging=false;a.secondaryChargeElapsed=0;}
      }else{a.secondaryCharging=false;a.secondaryChargeElapsed=0;a.secondaryChargeMultiplier=1;}
      this.updateMissileLock(a,subWeapon,i,dt,true);
      if (a.secondaryPending) {
        if (
          (data.weapons[sub].infiniteAmmo||a.ammo[sub]>0) && !data.weapons[sub].actionWeapon && !data.weapons[sub].mortar && a.secondaryEnabled !== false && availableSecondary.length>0 &&
          !subBlocked && this.time >= a.secondaryReady &&
          !a.secondaryRemaining &&
          !a.guarding &&
          !a.weaponHeatLocked[sub] &&
          a.en >= (data.weapons[sub].energyCost || 0) &&
          a.reloadSlot !== sub && a.secondaryReloadSlot !== sub
        ) {
          a.secondaryRemaining = burst.count;
          beginTurretSweep(a,data.weapons[sub],this.time);
          a.secondaryNext = this.time+(data.weapons[sub].secondaryWindup||0);
          if(data.weapons[sub].secondaryWindup){a.secondaryClip=data.weapons[sub].clip;a.secondaryClipStart=this.time;a.secondaryClipUntil=this.time+(data.weapons[sub].nativeTiming?.duration||1);}
          a.secondaryReady = this.time + burst.cooldown;
          a.weaponReady[sub]=a.secondaryReady;
        }
        a.secondaryPending = false;
      }
      if (a.guarding||subBlocked){a.secondaryRemaining=0;a.secondaryClipUntil=0;}
      while (a.secondaryRemaining && this.time + 1e-8 >= a.secondaryNext) {
        this.emit(a, sub, true);
        a.secondaryRemaining--;
        if(!a.secondaryRemaining&&data.weapons[sub].burstRecovery!=null){a.secondaryReady=this.time+data.weapons[sub].burstRecovery;a.weaponReady[sub]=a.secondaryReady;}
        const schedule=data.weapons[sub].fireCycle,index=burst.count-a.secondaryRemaining;
        a.secondaryNext += schedule?(schedule[index]?.time??0)-(schedule[index-1]?.time??0):burst.interval;
      }
      if (
        ((i.reload &&
          (a.slot < 3 ||
            a.ammo[a.slot] === weaponTuning(data, a.slot).magazine)) ||
          secondaryReloadPressed) &&
        !data.weapons[sub].infiniteAmmo &&
        !a.secondaryRemaining &&
        !a.secondaryReload &&
        a.ammo[sub] < weaponTuning(data, sub).magazine &&

        a.en >= (data.weapons[sub].reloadEnergy || 0)
      ) {
        a.en -= data.weapons[sub].reloadEnergy || 0;
        a.lastEnergyUse = this.time;
        a.secondaryReload = weaponTuning(data, sub).reload;
        a.secondaryReloadStart = this.time;
        a.secondaryReloadSlot = sub;
        this.event("reloadStart", {
          actor: a.id,
          unitId: a.unitId,
          x: a.x,
          y: a.y,
          slot: sub,
        });
      }
      const drive = a.transformed&&data.unit.abilities?.find(s=>s.type==='transform')?.deploymentMode?{x:0,y:0}:a.attack?.skill ? {x:Math.cos(a.attack.angle), y:Math.sin(a.attack.angle)} : i;
      const desired = movementVelocity(data.unit, a, drive);
      const systemMultiplier=systemSpeed(data.unit,a)*adaptabilitySpeed(data.unit,this.map,a)*(a.inSpace?1.25:1);desired.x*=systemMultiplier;desired.y*=systemMultiplier;
      if(a.attack?.skill){desired.x*=1.5;desired.y*=1.5;}
      const hover = a.hoverMovement && !a.inSpace && a.boosting;
      const driving = a.attack?.skill || a.boosting || length;
      const tau = (data.unit.vehicleController?.inertia || (a.attack?.skill ? 0.025 : hover ? (driving ? 0.38 : 0.65) : driving ? 0.12 : 0.18)*(a.inSpace?2:1))*inertiaMultiplier(data.unit,a,a.inSpace);
      const blend = 1 - Math.exp(-dt / tau);
      a.moveVX += (desired.x - a.moveVX) * blend;
      a.moveVY += (desired.y - a.moveVY) * blend;
      if (!driving && Math.hypot(a.moveVX, a.moveVY) < 0.5)
        a.moveVX = a.moveVY = 0;

      const movementFactor=data.weapons.reduce((factor,w,slot)=>w.firingMoveMultiplier!=null&&((slot===a.slot&&(i.fire||a.attack?.slot===slot||a.primaryRemaining))||(slot===a.secondarySlot&&a.secondaryRemaining)||this.time-(a.lastShot[slot]??-Infinity)<w.tuning.interval)?Math.min(factor,w.firingMoveMultiplier):factor,1);
      const velocity = { x: a.moveVX*movementFactor, y: a.moveVY*movementFactor };
      if (meleeAction(data,a) && !a.attack.skill && (a.attack.lungeEnd??data.melee.lungeEnd)>0 && a.attack.lungeDistance>0) {
        const elapsed = this.time - a.clipStart,
          m = {
            ...data.melee,
            lungeEnd: a.attack.lungeEnd ?? data.melee.lungeEnd,
          };
        const travel = (age) => {
          const t = clamp(age / m.lungeEnd, 0, 1);
          return a.attack.skill ? t * t * (3 - 2 * t) : t;
        };
        const slice = (travel(elapsed) - travel(elapsed - dt)) * m.lungeEnd;
        velocity.x +=
          (((Math.cos(a.attack.angle) * a.attack.lungeDistance) / m.lungeEnd) *
            slice) /
          dt;
        velocity.y +=
          (((Math.sin(a.attack.angle) * a.attack.lungeDistance) / m.lungeEnd) *
            slice) /
          dt;
      }
      // Capture eligibility at swing start; only the first swing's lunge gets the burst.
      if(meleeAction(data,a)&&!a.attack.skill&&a.attack.boostLunge&&this.time-a.clipStart<(a.attack.lungeEnd??data.melee.lungeEnd)){
        const multiplier=a.attack.boostLungeMultiplier??1.5;velocity.x*=multiplier;velocity.y*=multiplier;
      }
      const oldX = a.x,
        oldY = a.y;
      a.x = clamp(a.x + velocity.x * dt, 50, this.width - 50);
      a.y = clamp(a.y + velocity.y * dt, 50, this.height - 50);
      if (a.attack?.skill) {
        // Sweep the actual circular body, not the melee cone. Select the first contact.
        const dx=a.x-oldX, dy=a.y-oldY, length2=dx*dx+dy*dy;
        const wall=mapRayContact(this.map,oldX,oldY,a.x,a.y,true,TUNING.radius);
        let first=null, fraction=wall.t;
        for (const b of [...this.actors.values(),...(this.predictionTargets?.values()||[])]) {
          if (b.id===a.id || !this.hittable(b)) continue;
          const ox=oldX-b.x, oy=oldY-b.y;
          const c=ox*ox+oy*oy-(TUNING.radius*2)**2;
          const projection=ox*dx+oy*dy;
          const discriminant=projection*projection-length2*c;
          const t=c<=0 ? 0 : length2>0 && discriminant>=0 ? (-projection-Math.sqrt(discriminant))/length2 : Infinity;
          if (t>=0 && t<=1 && t<fraction) { first=b; fraction=t; }
        }
        if (first) {
          a.x=oldX+dx*fraction; a.y=oldY+dy*fraction;
          a.attack.hitIds.push(first.id);
          a.attack.endAt=this.time;
          if (this.enemy(a,first)) this.damage(first,a,data.skills[0],a.attack.angle);
        }else if(wall.obstacle){
          a.x=oldX+dx*wall.t;a.y=oldY+dy*wall.t;
          a.attack.endAt=this.time;
          this.damageBuilding(wall.obstacle,a,data.skills[0]);
        }
      }
      if(this.map?.environment==='space'||!noMovementCollision(data.unit,a))resolveMapCollision(this.map, a, TUNING.radius,this.time);
      a.vx = (a.x - oldX) / dt;
      a.vy = (a.y - oldY) / dt;
      a.walkSpeed = Math.hypot(a.x - oldX, a.y - oldY) / dt;
      // Inertial sliding does not request the walking animation.
      const movementInput=Math.hypot(i.x,i.y)>.01;
      if(wasBoosting&&!a.boosting&&!movementInput)a.restPoseUntil=this.time+1.35;
      a.moving = a.walkSpeed > 0.01 && (movementInput||a.boosting);
      if (a.moving) a.moveAngle = Math.atan2(a.y - oldY, a.x - oldX);
      if (a.moving && !a.boosting && !wasWalking) a.walkStart = this.time;
      const movement = locomotionKey(a);
      if (a.locomotion !== movement) {
        a.locomotion = movement;
        a.locomotionStart = this.time;
      }
      if (a.attack) {
        if (!a.attack.emitted && this.time >= a.attack.hitAt) {
          this.emit(a, a.attack.slot);
          a.attack.emitted = true;
        }
        const combo = activeMeleeCombo(data,a);
        const chain =
          meleeAction(data,a) &&
          !a.attack.skill && !a.attack.counter && !a.attack.clashFinish &&
          a.attack.comboIndex < data.weapons[a.attack.slot].combos.length - 1 &&
          (a.meleeBuffered || i.fire) &&
          !i.guard &&
          i.slot === a.attack.slot &&
          this.time - a.clipStart >= combo.hitEnd + 0.08;
        if (chain) {
          const age = this.time - a.clipStart;
          a.meleeTransition = {
            clip: combo.clip,
            sourceTime:
              combo.sourceWindup + (age - combo.hitStart) * combo.playbackRate,
            start: this.time,
          };
          a.cooldown = 0;
        }
        if (chain || this.time >= a.attack.endAt) {
          if (a.attack.skill) this.finishTackle(a);
          if (!chain) a.meleeBuffered = false;
          if (meleeAction(data,a)) {
            a.lastAttackSkill = !!a.attack.skill;
            a.lastMeleeCounter=!!a.attack.counter;
            a.lastMeleeEnd = this.time;
            a.lastMeleeCombo = a.attack.comboIndex;
            a.lastMeleeSlot=a.attack.slot;
            if (!a.attack.skill && !a.attack.clashFinish && (a.attack.counter||a.attack.comboIndex === data.weapons[a.attack.slot].combos.length - 1))
              a.cooldown = Math.max(
                a.cooldown,
                data.weapons[a.attack.slot].duel?.postFireActionInterval ??
                  data.weapons[a.attack.slot].recovery ??
                  1,
              );
            if (!a.attack.skill && !a.attack.clashFinish) a.weaponReady[a.attack.slot] = this.time + a.cooldown;
          }
          a.attack = null;
        }
      }
      const t = weaponTuning(data, a.slot);
      if (
        (a.reloadPending || i.reload) &&
        !a.primaryRemaining &&
        !(a.slot === 1 && data.weapons[1].duel) &&
        !a.switchUntil &&
        (!a.attack || a.attack.emitted) &&
        !a.reload &&
        t.magazine &&
        a.ammo[a.slot] < t.magazine &&
        a.en >= (data.weapons[a.slot].reloadEnergy || 0)
      ) {
        a.en -= data.weapons[a.slot].reloadEnergy || 0;
        a.lastEnergyUse = this.time;
        a.reload = t.reload;
        a.reloadStart = this.time;
        a.reloadSlot = a.slot;
        a.lastShot[a.slot] = -10;
        this.event("reloadStart", {
          actor: a.id,
          unitId: a.unitId,
          x: a.x,
          y: a.y,
          slot: a.slot,
        });
        a.reloadPending = false;
      }
      if (!t.magazine || a.ammo[a.slot] === t.magazine) a.reloadPending = false;
      const currentWeapon=data.weapons[a.slot];
      this.updateMissileLock(a,currentWeapon,i,dt);
      let wantsFire=!currentWeapon.mortar&&!currentWeapon.actionWeapon&&((currentWeapon.counter?.active||pressBurst(currentWeapon)||currentWeapon.fireMode==='semi')?!!a.firePressPending:i.fire),chargeMultiplier=1;
      a.firePressPending=false;
      if(currentWeapon.counter?.active){
        if(wantsFire){if(a.counterStance)a.counterStance=null;
          else if(!a.attack&&!a.switchUntil&&!a.guarding&&!a.reload&&a.cooldown<=0&&a.en>=(currentWeapon.energyCost||0)){
            a.counterStance={slot:a.slot};a.en-=currentWeapon.energyCost||0;a.lastEnergyUse=this.time;a.spawnProtectedUntil=0;
          }}
        wantsFire=false;a.meleeBuffered=false;
      }
      if(currentWeapon.chargeSeconds){
        const available=!a.switchUntil&&!i.guard&&!a.guarding&&!a.attack&&!a.reload&&a.cooldown<=0&&!a.weaponHeatLocked[a.slot]&&a.en>=(currentWeapon.energyCost||0);
        wantsFire=available&&a.chargeReleasePending&&a.charging;
        if(wantsFire&&(a.chargeElapsed||0)>=currentWeapon.chargeSeconds)chargeMultiplier=1.5;
        if(available&&i.fire){
          if(!a.charging)this.event("chargeStart",{actor:a.id,unitId:a.unitId,x:a.x,y:a.y,slot:a.slot});
          a.charging=true;a.chargeSlot=a.slot;
          const previous=a.chargeElapsed||0;
          a.chargeElapsed=Math.min(currentWeapon.chargeSeconds,previous+dt);
          if(previous<currentWeapon.chargeSeconds&&a.chargeElapsed>=currentWeapon.chargeSeconds){a.chargeFullAt=this.time;this.event("chargeReady",{actor:a.id,unitId:a.unitId,x:a.x,y:a.y,slot:a.slot});}
        }else{a.charging=false;a.chargeElapsed=0;}
      }else{a.charging=false;a.chargeElapsed=0;}
      a.chargeReleasePending=false;
      if (
        (wantsFire || (a.meleeBuffered && isMeleeSlot(data,a.slot))) &&
        !a.primaryRemaining &&
        !a.switchUntil &&
        !a.guarding &&
        !a.weaponHeatLocked[a.slot] &&
        !(a.reload && a.reloadSlot === a.slot) &&
        !a.attack &&
        a.cooldown <= 0 &&
        (!t.magazine || a.ammo[a.slot] > 0) &&
        a.en >= (data.weapons[a.slot].energyCost || 0)
      ) {
        if (isMeleeSlot(data,a.slot))
          a.comboIndex =
            !a.lastMeleeCounter && a.lastMeleeSlot===a.slot && this.time - a.lastMeleeEnd < 0.5
              ? (a.comboIndex + 1) % data.weapons[a.slot].combos.length
              : 0;
        const combo =
          isMeleeSlot(data,a.slot) ? data.weapons[a.slot].combos?.[a.comboIndex] : null;
        a.meleeBuffered = false;
        const last = a.lastShot[a.slot];
        const skip =
          a.slot === 1 && data.weapons[1].duel
            ? this.time - last <=
              data.weapons[1].duel.skipStartWindow +
                data.weapons[1].duel.fireInterval
            : a.slot === 2 && this.time - last < 0.2;
        const windup =
          isMeleeSlot(data,a.slot) ? (combo?.hitStart ?? 0.6) : skip ? 0 : t.windup;
        const duration =
          isMeleeSlot(data,a.slot)
            ? (combo?.animationDuration ?? data.melee.duration)
            : t.interval;
        a.cooldown = duration;
        a.weaponReady[a.slot] = this.time + duration;
        const clip = combo?.clip || data.weapons[a.slot].clip;
        if (clip) {
          a.clip = clip;
          a.clipStart = this.time;
          a.clipOnce = true;
          a.animationEnd =
            this.time +
            (isMeleeSlot(data,a.slot)
              ? duration
              : a.slot === 1
                ? 0.45
                : (data.animations[clip]?.duration??duration));
        }
        a.spawnProtectedUntil = 0;
        a.attack = {
          slot: a.slot,
          chargeMultiplier,
          guidanceTarget:a.missileLockProgress>=1?a.missileLockTarget:null,
          hitAt: this.time + windup,
          windup,
          endAt:
            this.time +
            (a.slot === 2
              ? windup + 0.001
              : !isMeleeSlot(data,a.slot)
                ? windup + 0.001
                : duration),
          duration,
          comboIndex: a.comboIndex,
          boostLunge: isMeleeSlot(data,a.slot)&&a.comboIndex===0&&a.boosting&&!currentWeapon.actionWeapon,
          lungeEnd: currentWeapon.meleeMotion?.lungeDuration ?? (combo
            ? Math.min(combo.additionalMovementEnd * duration, combo.hitStart)
            : data.melee.lungeEnd),
          hitStart: combo?.hitStart,
          hitEnd: combo?.hitEnd,
          angle: a.angle,
          hitIds: [],
          lungeDistance: currentWeapon.meleeMotion?.lungeDistance ?? Math.min(
            data.melee.lungeMax,
            data.melee.lungeBase + a.walkSpeed * data.melee.lungeSpeedFactor,
          ),
          emitted: false,
        };
        if(currentWeapon.startEffects?.length&&isMeleeSlot(data,a.slot))this.event('meleeStart',{actor:a.id,unitId:a.unitId,slot:a.slot,x:a.x,y:a.y,angle:a.angle});
        if(a.attack.boostLunge){
          a.attack.boostLungeMultiplier=1+(currentWeapon.boostLungeSpeedPercent??50)/100;
          const capacity=data.unit.boostCapacity??100;
          a.heat=Math.min(capacity,a.heat+(currentWeapon.boostLungeHeat??10));
          if(a.heat>=capacity&&!overboost){a.overheated=true;a.boosting=false;a.boostCooldown=TUNING.boostCooldown;}
        }
        if (windup === 0) {
          this.emit(a, a.slot);
          a.attack.emitted = true;
        }
      }
      if (
        (!a.attack || a.attack.slot === 2) &&
        (a.guarding || this.time >= a.animationEnd)
      )
        this.clip(
          a,
          a.guarding
            ? "Guard"
            : a.boosting || a.flying || (a.moving&&(a.inSpace||a.hoverMovement))
              ? i.x * Math.cos(a.angle) + i.y * Math.sin(a.angle) < -0.1
                ? "OnMovingReversing"
                : "OnMoving"
              : a.moving
                ? "OnMovingWalk"
                : "Common_Idle",
        );
    }
    for(const a of this.actors.values())recoverAtHeadquarters(this,a,unitData(this.data,a).unit,dt);
    if(this.localPilotId&&this.map?.environment!=='space'){
      const a=this.actors.get(this.localPilotId);
      if(a&&this.hittable(a))for(const b of this.predictionTargets?.values()||[]){
        if(!this.hittable(b)||noMovementCollision(unitData(this.data,a).unit,a)||noMovementCollision(unitData(this.data,b).unit,b))continue;
        const dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy),push=TUNING.radius*2-d;
        if(push>0){a.x+=(d?dx/d:1)*push;a.y+=(d?dy/d:0)*push;}
      }
    }
    const live = [...this.actors.values()].filter((a) => this.hittable(a));
    const actorOrder=new Map(live.map((a,i)=>[a,i]));
    const collidable=live.filter(a=>!a.clash&&!noMovementCollision(unitData(this.data,a).unit,a));
    if(this.map?.environment!=='space')this.separateActors(collidable);
    for (const a of live) if(this.map?.environment==='space'||!noMovementCollision(unitData(this.data,a).unit,a))resolveMapCollision(this.map, a, TUNING.radius,this.time);
    this.actorGrid.clear();for(const actor of live)this.actorGrid.insert(actor);
    // Index only interceptable missiles once; preserve projectile order for melee hits.
    let missileOrder=null;
    // Continuous active window; each target can be damaged only once per swing.
    for (const a of live) {
      const data = unitData(this.data, a);
      if (!meleeAction(data,a) || a.attack.skill) continue;
      const elapsed = this.time - a.clipStart,
        m = data.melee;
      if (
        elapsed < (a.attack.hitStart ?? m.hitStart) ||
        elapsed >= (a.attack.hitEnd ?? m.hitEnd)
      )
        continue;
      if(!missileOrder){this.meleeMissileGrid??=new SpatialGrid(160);this.meleeMissileGrid.clear();missileOrder=new Map();for(let i=0;i<this.projectiles.length;i++){const p=this.projectiles[i];if(p.hp>0&&p.life>0){this.meleeMissileGrid.insert(p);missileOrder.set(p,i);}}}
      const interceptRange=(weaponTuning(data,a.attack.slot).range*1.35+TUNING.radius)*.9;
      for(const p of this.meleeMissileGrid.query(a.x-interceptRange,a.y-interceptRange,a.x+interceptRange,a.y+interceptRange).sort((a,b)=>missileOrder.get(a)-missileOrder.get(b))) {
        const owner=this.actors.get(p.owner);
        if(p.hp>0 && p.life>0 && owner && this.enemy(a,owner) &&
          canIntercept(unitData(this.data,p).weapons[p.slot],data.weapons[a.attack.slot]) && distance(a,p)<(weaponTuning(data,a.attack.slot).range*1.35+TUNING.radius)*0.9 &&
          (distance(a,p)<(TUNING.radius*2+30)*0.9 || Math.abs(wrap(Math.atan2(p.y-a.y,p.x-a.x)-a.angle))<1.2) &&
          mapRayHit(this.map,a.x,a.y,p.x,p.y)===Infinity) this.interceptProjectile(p,100);
      }
      const meleeRange=(weaponTuning(data,a.attack.slot).range*1.35+TUNING.radius)*.9;
      const meleeTargets=this.actorGrid.query(a.x-meleeRange,a.y-meleeRange,a.x+meleeRange,a.y+meleeRange).sort((b,c)=>actorOrder.get(b)-actorOrder.get(c));
      for (const b of meleeTargets) {
        if (a.attack.hitIds.length >= m.maxTargets) break;
        if (
          !this.hittable(b) ||
          !this.enemy(a, b) ||
          a.attack.hitIds.includes(b.id) ||
          ((a.attack.counter||a.attack.clashFinish)&&b.id!==a.attack.counterTarget) ||
          distance(a, b) >=
            (weaponTuning(data,a.attack.slot).range * 1.35 + TUNING.radius) * 0.9 ||
          mapRayHit(this.map, a.x, a.y, b.x, b.y) !== Infinity
        )
          continue;
        if (
          (data.weapons[a.attack.slot].meleeMotion || a.attack.skill || distance(a, b) > (TUNING.radius * 2 + 30) * 0.9) &&
          Math.abs(wrap(Math.atan2(b.y - a.y, b.x - a.x) - a.angle)) >=
            (data.weapons[a.attack.slot].meleeMotion?.halfAngleDegrees!=null?data.weapons[a.attack.slot].meleeMotion.halfAngleDegrees*Math.PI/180:a.attack.skill ? 1.3 : 1.2)
        )
          continue;
        if(tryClash(this,a,b))break;
        a.attack.hitIds.push(b.id);
        const c = activeMeleeCombo(data,a);
        const weapon = a.attack.skill
          ? data.skills[0]
          : c
            ? {
                ...data.weapons[a.attack.slot],
                damageComponents: (a.attack.counter||a.attack.clashFinish)?finisherDamageComponents(data,a):Object.fromEntries(Object.entries(data.weapons[a.attack.slot].damageComponents).map(([k,v])=>[k,v*(c.strikes||1)])),
                nativePayload: { DpDamage: a.attack.clashFinish?clashFinisherDP(data,a):c.dpDamage*(c.strikes||1) },
              }
            : data.weapons[a.attack.slot];
        const finisher=a.attack.clashFinish;
        this.damage(b, a, weapon, a.angle);
        if(finisher)repel(this,b,a.angle,.6,true);
        if(!a.attack)break;
      }
      if(!a.attack||a.attack.counter||a.attack.clashFinish)continue;
      const buildingReach=(weaponTuning(data,a.attack.slot).range*1.35+TUNING.radius)*.9;
      for (const building of readMapCandidates(this.map,a.x-buildingReach,a.y-buildingReach,a.x+buildingReach,a.y+buildingReach)) {
        if (
          !building.id ||
          !building.hp ||
          a.attack.hitBuildings?.includes(building.id)
        )
          continue;
        const point = nearestBuildingPoint(building, a.x, a.y);
        if (
          distance(a, point) >= (weaponTuning(data,a.attack.slot).range * 1.35 + TUNING.radius) * 0.9 ||
          (distance(a, point) > (TUNING.radius * 2 + 30) * 0.9 && Math.abs(wrap(Math.atan2(point.y - a.y, point.x - a.x) - a.angle)) >=
            1.2)
        )
          continue;
        const obstruction = mapRayContact(
          this.map,
          a.x,
          a.y,
          point.x + (point.x - a.x) * 0.001,
          point.y + (point.y - a.y) * 0.001,
        );
        if (obstruction.obstacle?.id !== building.id) continue;
        (a.attack.hitBuildings ||= []).push(building.id);
        this.damageBuilding(
          building,
          a,
          a.attack.skill ? data.skills[0] : data.weapons[a.attack.slot],
          1, point,
        );
      }
    }
    this.shieldCollisionCache ||= new Map();this.shieldCollisionCache.clear();
    // Relative swept segments catch fast vulcan rounds crossing a moving missile.
    const interceptableMissiles=this.projectiles.filter(p=>p.hp>0&&p.life>0);
    // Missiles query compatible projectile classes. Resolve pairs in projectile
    // order afterward to preserve kills, equal-distance ties and fallback targets.
    for(const grid of this.interceptionGrids.values())grid.clear();
    const allowed=new Set(),missileClasses=new Map(),interceptors=new Map(),pairs=new Map();
    for(const missile of interceptableMissiles){
      const weapon=unitData(this.data,missile).weapons[missile.slot];
      const classes=weapon.projectile?.interceptedBy??['melee','vulcan'];
      missileClasses.set(missile,classes);for(const kind of classes)allowed.add(kind);
    }
    if(allowed.size)for(const bullet of this.projectiles){
      if(bullet.life<=0||bullet.mine||bullet.flame)continue;
      const weapon=unitData(this.data,bullet).weapons[bullet.slot],kind=interceptionClass(weapon);
      if(!allowed.has(kind))continue;
      const shooter=this.actors.get(bullet.owner);if(!shooter)continue;
      const bx=Math.cos(bullet.angle)*bullet.speed*dt,by=Math.sin(bullet.angle)*bullet.speed*dt;
      interceptors.set(bullet,{weapon,shooter,bx,by,vx:Math.cos(bullet.angle)*bullet.speed,vy:Math.sin(bullet.angle)*bullet.speed});
      let grid=this.interceptionGrids.get(kind);if(!grid){grid=new SpatialGrid(256);this.interceptionGrids.set(kind,grid);}
      grid.insert(bullet,Math.min(bullet.x,bullet.x+bx),Math.min(bullet.y,bullet.y+by),Math.max(bullet.x,bullet.x+bx),Math.max(bullet.y,bullet.y+by));
    }
    for(const missile of interceptableMissiles){
      const owner=this.actors.get(missile.owner);if(!owner)continue;
      const vx=Math.cos(missile.angle)*missile.speed,vy=Math.sin(missile.angle)*missile.speed,ex=missile.x+vx*dt,ey=missile.y+vy*dt;
      for(const kind of new Set(missileClasses.get(missile))){
        const grid=this.interceptionGrids.get(kind);if(!grid)continue;
        for(const bullet of grid.query(Math.min(missile.x,ex)-30,Math.min(missile.y,ey)-30,Math.max(missile.x,ex)+30,Math.max(missile.y,ey)+30,this.nearbyInterceptors)){
          const info=interceptors.get(bullet);if(!this.enemy(info.shooter,owner))continue;
          const dx=(info.vx-vx)*dt,dy=(info.vy-vy)*dt,x=bullet.x-missile.x,y=bullet.y-missile.y;
          const t=clamp(-(x*dx+y*dy)/(dx*dx+dy*dy||1),0,1);
          if(Math.hypot(x+dx*t,y+dy*t)>=30)continue;
          let candidates=pairs.get(bullet);if(!candidates){candidates=[];pairs.set(bullet,candidates);}candidates.push({missile,t});
        }
      }
    }
    for(const bullet of pairs.size?this.projectiles:[]) {
      const candidates=pairs.get(bullet);if(!candidates||bullet.life<=0)continue;
      const {weapon:bulletWeapon,shooter,bx,by}=interceptors.get(bullet);
      let nearest=null,nearestT=Infinity;
      for(const {missile,t} of candidates) {
        if(!(missile.hp>0)||missile.life<=0||t>=nearestT)continue;
        const hitRadius=TUNING.projectileHitRadius;
        const blocked=this.actorGrid.query(Math.min(bullet.x,bullet.x+bx*t)-hitRadius,Math.min(bullet.y,bullet.y+by*t)-hitRadius,Math.max(bullet.x,bullet.x+bx*t)+hitRadius,Math.max(bullet.y,bullet.y+by*t)+hitRadius).some(a=>{
          if(!this.hittable(a) || !this.enemy(shooter,a))return false;
          const k=clamp(((a.x-bullet.x)*bx+(a.y-bullet.y)*by)/(bx*bx+by*by||1),0,t);
          return Math.hypot(a.x-bullet.x-bx*k,a.y-bullet.y-by*k)<TUNING.projectileHitRadius;
        });
        if(!blocked && t<nearestT &&
          mapRayHit(this.map,bullet.x,bullet.y,bullet.x+Math.cos(bullet.angle)*bullet.speed*dt*t,bullet.y+Math.sin(bullet.angle)*bullet.speed*dt*t)===Infinity){nearest=missile;nearestT=t;}
      }
      if(nearest){
        this.interceptProjectile(nearest,Object.values(bulletWeapon.damageComponents).reduce((a,b)=>a+b,0));
        bullet.life=0;
      }
    }
    for (const p of this.projectiles) {
      if(p.life<=0)continue;
      if(p.flame){updateFlame(this,p,dt);continue;}
      const data = unitData(this.data, p);
      const x = p.x,
        y = p.y;
      const target = this.actors.get(p.target) || this.predictionTargets?.get(p.target);
      const hitRadius=TUNING.projectileHitRadius*(data.weapons[p.slot].projectile?.hitRadiusMultiplier||1);
      const wire=data.weapons[p.slot].projectile?.trackingSeconds??data.weapons[p.slot].projectile?.wireSeconds;
      if(wire!=null&&this.time-p.t>=wire)p.target=null;
      const turnRate = (wire==null||this.time-p.t<wire)?data.weapons[p.slot].projectile?.homingTurnRate||0:0;
      if(p.bomb)p.elevation=Math.max(0,p.bombHeight-.5*p.bombGravity*(this.time-p.t)**2);
      if(p.initialElevation&&!p.bomb){const floor=waterAt(this.map,p)?-15:1,t=Math.min(1,(this.time-p.t)/Math.max(.2,Math.min(1,data.weapons[p.slot].tuning.range/p.speed)));p.elevation=p.initialElevation+(floor-p.initialElevation)*t;}
      if (target?.hp > 0 && turnRate) {
        const delta = wrap(
          Math.atan2(target.y - p.y, target.x - p.x) - p.angle,
        );
        p.angle = wrap(p.angle + clamp(delta, -turnRate * dt, turnRate * dt));
      }
      if(p.mine){
        const source=this.actors.get(p.owner),radius=data.weapons[p.slot].mine.fuseRadius;
        const triggered=this.actorGrid.query(p.x-radius,p.y-radius,p.x+radius,p.y+radius).some(a=>this.hittable(a)&&this.enemy(source,a)&&!a.boosting&&!a.flying&&(a.elevation||0)<=1&&Math.hypot(a.x-p.x,a.y-p.y)<=radius);
        if(!triggered&&p.life>dt){p.life-=dt;continue;}p.life=0;
      }
      const travel=p.groundTarget?Math.min(dt,p.flightRemaining??p.life):dt;
      p.x += Math.cos(p.angle) * p.speed * travel;
      p.y += Math.sin(p.angle) * p.speed * travel;
      if(p.groundTarget){
        p.flightRemaining=(p.flightRemaining??p.life)-dt;
        if(p.flightRemaining<=0){p.x=p.groundTarget.x;p.y=p.groundTarget.y;p.life=0;}
      }
      p.life -= dt;
      const owner = this.actors.get(p.owner);
      if (!owner) {
        this.event("hit",{x:p.x,y:p.y,elevation:p.elevation,angle:p.angle,unitId:p.unitId,effect:data.weapons[p.slot].hitEffect,damage:0});
        p.life = 0;
        continue;
      }
      const contact = (p.groundTarget||p.mine)?{t:Infinity}:mapRayContact(this.map, x, y, p.x, p.y,false,0,b=>buildingAcceptsWeapon(b,data.weapons[p.slot],owner.team)),
        wall = contact.t;
      let hit=null,nearest=wall,hitShield=false;
      const queryRadius=Math.max(hitRadius,100);
      for(const b of (p.groundTarget||p.mine)?[]:this.actorGrid.query(Math.min(x,p.x)-queryRadius,Math.min(y,p.y)-queryRadius,Math.max(x,p.x)+queryRadius,Math.max(y,p.y)+queryRadius,this.nearbyActors)){
        if(p.groundTarget||p.mine||!this.hittable(b)||!this.enemy(owner,b))continue;
        const body=bodyRay(x,y,p.x,p.y,b,hitRadius);
        let boxes=this.shieldCollisionCache.get(b.id);
        if(b.shield>0&&!boxes){boxes=shieldBoxes(unitData(this.data,b),b,this.time);this.shieldCollisionCache.set(b.id,boxes);}
        const plate=b.shield>0?shieldRay(boxes,x,y,p.x,p.y):Infinity;
        const k=Math.min(body,plate);
        if(k<nearest){nearest=k;hit=b;hitShield=plate<=body;}
      }
      if(hit){
        p.x=x+(p.x-x)*nearest;p.y=y+(p.y-y)*nearest;
        this.damage(hit,owner,projectileWeapon(data.weapons[p.slot],p),p.angle,{x:p.x,y:p.y,shield:hitShield});
        p.directHit=hit.id;p.life=0;
      }
      const weapon = projectileWeapon(data.weapons[p.slot],p);
      if (!hit && wall !== Infinity) {
        const impact={x:x+(p.x-x)*wall,y:y+(p.y-y)*wall,angle:p.angle,elevation:p.elevation};
        this.damageBuilding(contact.obstacle, owner, weapon, 1, impact);
        p.directBuilding = contact.obstacle?.id;
        p.x = x + (p.x - x) * wall;
        p.y = y + (p.y - y) * wall;
        p.life = 0;
        if(!contact.obstacle.headquarters||contact.obstacle.owner===owner?.team)this.event("hit", {
          x: p.x,
          y: p.y,
          elevation:p.elevation,
          angle: p.angle,
          unitId: p.unitId,
          effect: weapon.hitEffect || (weapon.type === "melee" ? "Cqb_Hit_1" : null),
        });
      }
      if(p.life<=0 && !hit && wall===Infinity && !weapon.nativePayload?.ProjectileExplosionRange)
        this.event("hit",{x:p.x,y:p.y,elevation:p.elevation,angle:p.angle,unitId:p.unitId,effect:weapon.hitEffect,damage:0});
      if (p.life <= 0 && weapon.nativePayload?.ProjectileExplosionRange) {
        this.event("hit", {
          x: p.x,
          y: p.y,
          elevation:p.elevation,
          angle: p.angle,
          effect: weapon.hitEffect || (weapon.type === "melee" ? "Cqb_Hit_1" : null),
          owner: owner?.id,
          damage: 0,
        });
        const splashWeapon=splashDamageWeapon(weapon);
        const payload = weapon.nativePayload;
        const {inner,outer}=splashRadii(weapon,TUNING.scale);
        for (const building of readMapCandidates(this.map,p.x-outer,p.y-outer,p.x+outer,p.y+outer)) {
          if (building.material==="tree" || !building.id || (building.id === p.directBuilding && weapon.explosionDamage==null) || !building.hp)
            continue;
          const point = nearestBuildingPoint(building, p.x, p.y),
            dist = distance(point, p);
          if (dist <= outer)
            this.damageBuilding(
              building,
              owner,
              splashWeapon,
              dist <= inner
                ? 1
                : (payload.ProjectileBlastDamageModifier ?? 0.2),
            );
        }
        for (const victim of this.actorGrid.query(p.x-outer,p.y-outer,p.x+outer,p.y+outer).sort((a,b)=>actorOrder.get(a)-actorOrder.get(b))) {
          if (
            !this.hittable(victim) ||
            (victim.id === p.directHit && weapon.explosionDamage==null) ||
            !owner ||
            !this.enemy(owner, victim)
          )
            continue;
          const dist = Math.hypot(victim.x - p.x, victim.y - p.y);
          if (dist > outer) continue;
          const factor =
            dist <= inner ? 1 : (payload.ProjectileBlastDamageModifier ?? 0.2);
          this.damage(
            victim,
            owner,
            {
              ...splashWeapon,
              nativePayload:{...splashWeapon.nativePayload,DpDamage:(splashWeapon.nativePayload?.DpDamage||0)*factor},
              damageComponents: Object.fromEntries(
                Object.entries(splashWeapon.damageComponents).map(([k, v]) => [
                  k,
                  v * factor,
                ]),
              ),
            },
            Math.atan2(victim.y - p.y, victim.x - p.x),
            p,
          );
        }
      }
    }
    this.retainProjectiles(p=>p.life>0);
    this.finishMatch();
  }
  separateActors(actors) {
    if(actors.length<2)return;
    // Positions stay in double precision and pairs keep simulation insertion order.
    // Wide, mutable actor records are only written for pairs that actually touch.
    const length=actors.length*2;
    if(!this.contactPositions||this.contactPositions.length<length)this.contactPositions=new Float64Array(length);
    const xy=this.contactPositions,diameter=TUNING.radius*2;
    for(let i=0;i<actors.length;i++){xy[i*2]=actors[i].x;xy[i*2+1]=actors[i].y;}
    for(let pass=0;pass<4;pass++){
      let overlapping=false;
      for(let i=0;i<length;i+=2){
        let ax=xy[i],ay=xy[i+1];
        for(let j=i+2;j<length;j+=2){
          const dx=xy[j]-ax,dy=xy[j+1]-ay;
          if(Math.abs(dx)>=diameter||Math.abs(dy)>=diameter)continue;
          const d=Math.hypot(dx,dy);
          if(d>=diameter)continue;
          overlapping=true;
          const nx=d?dx/d:1,ny=d?dy/d:0,push=(diameter-d)/2;
          xy[i]=ax=clamp(ax-nx*push,50,this.width-50);
          xy[i+1]=ay=clamp(ay-ny*push,50,this.height-50);
          xy[j]=clamp(xy[j]+nx*push,50,this.width-50);
          xy[j+1]=clamp(xy[j+1]+ny*push,50,this.height-50);
        }
      }
      if(!overlapping){if(pass===0)return;break;}
    }
    for(let i=0;i<actors.length;i++){actors[i].x=xy[i*2];actors[i].y=xy[i*2+1];}
  }
  retainProjectiles(keep){return compactProjectiles(this.projectiles,this.projectilePool,keep);}
  clearProjectiles(){this.retainProjectiles(()=>false);}
  snapshot({local=false,borrowed=false,forWorkerDelta=false}={}) {
    return {
      type: "state",
      time: this.time,
      match: forWorkerDelta ? this.match : structuredClone(this.match),
      points: forWorkerDelta ? this.points : structuredClone(this.points),
      buildings: (this.map?.obstacles || [])
        .filter((o) => o.id)
        .map((o) => ({ id: o.id, hp: o.hp })),
      killFeed: this.killFeed,
      actors: forWorkerDelta ? [...this.actors.values()] : [...this.actors.values()].map(actor=>{if(local)return {...actor};const wire={};for(const key of Object.keys(actor))if(wireActorKey(key))wire[key]=actor[key];return wire;}),
      projectiles: borrowed?this.projectiles:this.projectiles.map(copyProjectile),
      events: this.events,
    };
  }
}

export const wireActorKey = key => key !== 'input' && !/^ai[A-Z]/.test(key);

export function intercept(origin, target, speed) {
  if (!(speed > 0)) return null;
  const x = target.x - origin.x,
    y = target.y - origin.y,
    vx = target.vx || 0,
    vy = target.vy || 0;
  const a = vx * vx + vy * vy - speed * speed,
    b = 2 * (x * vx + y * vy),
    c = x * x + y * y;
  let roots;
  if (Math.abs(a) < 1e-8) roots = Math.abs(b) < 1e-8 ? [] : [-c / b];
  else {
    const d = b * b - 4 * a * c;
    if (d < 0) return null;
    roots = [(-b - Math.sqrt(d)) / (2 * a), (-b + Math.sqrt(d)) / (2 * a)];
  }
  const t = roots.filter((t) => t >= 0).sort((a, b) => a - b)[0];
  return t === undefined
    ? null
    : { x: target.x + vx * t, y: target.y + vy * t, t };
}

export function lockAimPoint(data, actor, target, origin = actor) {
  if (isMeleeSlot(data,actor.slot) || data.weapons[actor.slot]?.lockSeconds) return target;
  const tune = weaponTuning(data, actor.slot);
  const speed=tune.speed*(data.weapons[actor.slot]?.chargeSeconds&&actor.chargeElapsed>=data.weapons[actor.slot].chargeSeconds?1.25:1);
  const point = intercept(origin, target, speed);
  return point && point.t * speed <= tune.range ? point : target;
}

function projectileWeapon(weapon,p){
 const factor=p.chargeMultiplier||1;
 if(factor>1&&weapon.fullCharge)return {...weapon,damagePerShot:weapon.fullCharge.damage,damageComponents:weapon.fullCharge.damageComponents??{beam:weapon.fullCharge.damage},nativePayload:{...weapon.nativePayload,DpDamage:weapon.fullCharge.dpDamage??(weapon.nativePayload?.DpDamage||0)*factor}};
 return factor===1?weapon:{...weapon,damageComponents:Object.fromEntries(Object.entries(weapon.damageComponents).map(([k,v])=>[k,v*factor])),nativePayload:{...weapon.nativePayload,DpDamage:(weapon.nativePayload?.DpDamage||0)*factor}};
}

function schedulePrimary(a,w,slot,t,time,secondary,followup){
      if (!secondary && !followup) {
        a.cooldown = Math.max(
          0,
          t.interval -
            (/Bazooka|BeamSpray|BeamRifle|180mmCannon|_BR$/i.test(w.id)
              ? a.attack?.windup || 0
              : 0),
        );
        a.weaponReady[slot] = time + a.cooldown;
      }
      if (!secondary && !followup && w.volley) {
        a.primaryRemaining = w.volley.count - 1;
        a.primaryNext = time + w.volley.interval;
        a.primaryBurstSlot = slot;
        a.primaryGuidanceTarget = a.attack?.guidanceTarget || null;
      }
}
