import {GroundParticles} from "./ground-particles.js";
import {settings} from "./settings.js";
import { unitData } from "./catalog.js";
import { muzzlePosition, OverheatSmoke } from "./skeleton.js";
import { TUNING } from "./simulation.js";
import { assetUrl } from "./assets.js";

export const effectDuration = (e) =>
  e.duration ?? (e.endFrame - e.startFrame + 1) / e.fps;
export function effectFrame(e, age) {
  return age < 0 || age >= effectDuration(e)
    ? null
    : Math.min(e.endFrame, e.startFrame + Math.floor(age * e.fps));
}
export function eventEffects(data, event) {
  data = unitData(data, event);
  if (event.type === "boostStart") return ["Boost_Start"];
  if (event.type === "fire") {
    const w = event.skill ? data.skills[0] : data.weapons[event.slot];
    return event.slot === 0
      ? w.combos?.[event.comboIndex || 0]?.swingEffects ||
          (w.attack?.steps || []).flatMap((s) => s.swingEffects || [])
      : w.muzzleEffects || [];
  }
  if (["hit", "block", "stun"].includes(event.type))
    return event.effect ? [event.effect] : [];
  if (event.type === "destroy") return [data.unit.presentation.deathEffect];
  if (event.type === "buildingDestroyed")
    return [data.unit.presentation.deathEffect];
  return [];
}
export async function loadEffects(data) {
  const files = new Set(
    Object.values(data.effects).map((e) => "effects/" + e.texture),
  );
  if(data.presentation?.deathTransition){files.add(data.presentation.deathTransition.texture);for(const texture of data.presentation.deathTransition.crackTextures||[])files.add(texture);}
  for (const w of [data, ...Object.values(data.roster || {})].flatMap(
    (d) => d.weapons,
  ))
    if (w.projectile) {
      files.add(w.projectile.texture.replace("../../", ""));
      if (w.projectile.trail) files.add(w.projectile.trail.texture);
    }
  const images = {};
  await Promise.all(
    [...files].map(async (file) => {
      const img = new Image();
      img.src = assetUrl(file);
      await img.decode();
      images[file] = img;
    }),
  );
  return images;
}
// Bake reusable halo frames at native sprite resolution. Quantize the blur
// radius so camera zoom cannot accumulate an unbounded set of variants.
const halos = new WeakMap();
const haloEntries = [];
let haloBytes = 0;
const haloByteLimit = 12 * 1024 * 1024;
function haloFrame(image, frame, width, height, radius, color) {
  let frames = halos.get(image);
  if (!frames) halos.set(image, frames = new Map());
  const key = frame + "/" + radius + "/" + color;
  if (frames.has(key)) return frames.get(key);
  const tile = document.createElement("canvas");
  const pad = radius * 2;
  tile.width = Math.ceil(width) + pad*2;
  tile.height = height + pad*2;
  const brush = tile.getContext("2d");
  brush.shadowColor = color;
  brush.shadowBlur = radius;
  brush.drawImage(image,frame*width,0,width,height,pad,pad,width,height);
  const bytes = tile.width * tile.height * 4;
  while (haloEntries.length && haloBytes + bytes > haloByteLimit) {
    const oldest = haloEntries.shift();
    oldest.frames.delete(oldest.key);
    haloBytes -= oldest.bytes;
  }
  if (bytes <= haloByteLimit) {
    haloEntries.push({frames,key,bytes});
    haloBytes += bytes;
    frames.set(key,tile);
  }
  return tile;
}
export function drawEffect(
  ctx,
  data,
  images,
  id,
  x,
  y,
  age,
  angle = 0,
  scale = TUNING.scale,
  crowded = false,
) {
  const effect = data.effects[id];
  if (!effect) return false;
  const frame = effectFrame(effect, age);
  if (frame === null) return false;
  const image = images["effects/" + effect.texture];
  if(!image)return false;
  const width = image.width / effect.frames,
    height = image.height;
  const size =
    scale *
    (effect.scaleFrom +
      ((effect.scaleTo - effect.scaleFrom) * age) / effectDuration(effect));
  const forward = effect.offset.y + effect.drift * age,
    lateral = effect.offset.x;
  ctx.save();
  ctx.translate(
    x + (Math.cos(angle) * forward - Math.sin(angle) * lateral) * scale,
    y + (Math.sin(angle) * forward + Math.cos(angle) * lateral) * scale,
  );
  ctx.rotate(angle + ((effect.rotation + 90) * Math.PI) / 180);
  ctx.scale(size, size);
  ctx.globalAlpha *= effect.alpha;
  if (!crowded && /Cqb_(Fire|Hit)|Beam_Fire|MG_Fire|BZ_Fire/.test(id)) {
    ctx.shadowColor = /Pink/.test(id) ? "#ff83cf66" : /Yellow/.test(id) ? "#ffe57966" : /Cqb_Hit/.test(id) ? "#fff1b740" : "#ffd38a66";
    const blur = /Cqb_Hit/.test(id) ? 4 : 6;
    if (typeof document !== "undefined" && ctx.getTransform) {
      const transform = ctx.getTransform();
      const radius = Math.min(20,Math.max(1,Math.round(blur/Math.max(.1,Math.hypot(transform.a,transform.b)))));
      const tile = haloFrame(image,frame,width,height,radius,ctx.shadowColor);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tile,-width/2-radius*2,-height/2-radius*2);
      ctx.restore();
      return true;
    }
    ctx.shadowBlur = blur;
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    image,
    frame * width,
    0,
    width,
    height,
    -width / 2,
    -height / 2,
    width,
    height,
  );
  ctx.restore();
  return true;
}
export function drawProjectile(ctx, data, images, p, elapsed = 0, crowded = false) {
  data = unitData(data, p);
  const config = data.weapons[p.slot].projectile,
    img = images[config.texture.replace("../../", "")];
  const distance =
    Math.min(elapsed, p.life) * p.speed +
    (config.forwardOffset || 0) * TUNING.scale;
  ctx.save();
  ctx.translate(
    p.x + Math.cos(p.angle) * distance,
    p.y + Math.sin(p.angle) * distance,
  );
  ctx.rotate(p.angle + Math.PI / 2 + ((config.rotation || 0) * Math.PI) / 180);
  if (!crowded && config.trail?.kind === "beam") {
    ctx.shadowColor = config.trail.color + "66";
    ctx.shadowBlur = config.trail.glow * 0.4;
    ctx.globalCompositeOperation = "source-over";
  }
  if (config.tracer && !config.trail) {
    ctx.strokeStyle = "#ffe8aa";
    ctx.lineWidth = 4;
    ctx.shadowColor = "#ffbb55";
    ctx.shadowBlur = crowded ? 0 : 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, Math.min(65, p.speed * 0.035));
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.scale(TUNING.scale * config.scale, TUNING.scale * config.scale * (config.lengthScale ?? 1));
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha *= config.alpha ?? 1;
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  ctx.restore();
}
export class CombatEffects {
  constructor(data, images, audio) {
    this.data = data;
    this.images = images;
    this.audio = audio;
    this.events = new Map();
    this.seen = new Map();
    this.drawn = 0;
    this.smoke = new OverheatSmoke();
    this.particles = new GroundParticles();
  }
  ingest(events, time, listener, enabled) {
    for (const e of events)
      if (!this.seen.has(e.id)) {
        this.seen.set(e.id, time);
        this.events.set(e.id, { ...e, soundPlayed: false });
        if (
          enabled &&
          time - e.t < 0.2 &&
          e.type === "dryFire" &&
          e.actor === listener?.id
        )
          this.audio.dryFire();
        if (
          enabled &&
          time - e.t < 0.5 &&
          e.type === "kill" &&
          e.actor === listener?.id
        )
          this.audio.play(this.data.audio.kill, listener, listener);
        if (enabled && time - e.t < 0.2 && e.type === "fire")
          this.audio.play(
            (e.skill
              ? unitData(this.data, e).skills[0]
              : unitData(this.data, e).weapons[e.slot]
            ).sound,
            e,
            listener,
            e.actor === listener?.id ? 1 : 0.6,
          );
        if (
          enabled &&
          time - e.t < 0.2 &&
          ["reloadStart", "reloadEnd", "switchMelee", "switchRanged"].includes(
            e.type,
          )
        )
          this.audio.play(this.data.audio[e.type], e, listener);
        if (enabled && time - e.t < 0.2 && ["chargeStart","chargeReady","missileLockReady"].includes(e.type) && (e.type!=="missileLockReady"||e.actor===listener?.id))
          this.audio.play(this.data.audio[e.type],e,listener);
        if (enabled && time - e.t < 0.2 && e.type === "landing")
          this.audio.play(this.data.audio.landing, e, listener);
        if (enabled && time - e.t < 0.2 && e.type === "boostStart")
          this.audio.play(this.data.audio.boostStart, e, listener);
        if (enabled && time - e.t < 0.2 && e.type === "destroy")
          this.audio.play(this.data.audio.death, e, listener, 0.4);
      }
    for (const [id, t] of this.seen) if (time - t > 8) this.seen.delete(id);
    for (const [id, e] of this.events)
      if (time - e.t > 5) this.events.delete(id);
  }
  clearMotion(){this.particles.clear();}
  updateMotion(actors,time,visible=()=>true){this.particles.update(actors,time,settings.particles,visible);}
  drawGround(ctx,actors,time,visible=()=>true){
    this.updateMotion(actors,time,visible);this.particles.draw(ctx,time);
  }
  draw(ctx, actors, time, listener, enabled, visible = () => true, crowded = false) {
    this.smoke.update(this.data,actors.filter(visible),time);
    this.smoke.draw(ctx,time);
    this.drawn = 0;
    const byId = new Map(actors.map(a => [a.id, a]));
    const muzzles=new Map();
    const fireMuzzle=(actor,e)=>{
      const model=unitData(this.data,actor),mounts=model.weapons[e.slot].muzzle.mounts?.length||1;
      const key=`${actor.id}:${e.slot}:${(e.primaryBarrel||0)%mounts}:${(e.barrel||0)%2}`;
      if(!muzzles.has(key)){
        const ammo=[...actor.ammo];ammo[2]=e.barrel;
        const point=muzzlePosition(this.data,{...actor,ammo,secondaryBarrel:e.barrel,primaryBarrel:e.primaryBarrel},e.slot,actor.renderTime??time);
        point.y-=actor.elevation||0;muzzles.set(key,point);
      }
      return muzzles.get(key);
    };
    for (const e of this.events.values()) {
      const ids = e.effectIds ??= eventEffects(this.data, e);
      const delay = e.type === "destroy" && !e.immediate ? this.data.presentation.deathDelay : 0,
        age = time - e.t - delay;
      if (age < 0) continue;
      if(!ids.some(id=>this.data.effects[id]&&age<effectDuration(this.data.effects[id]))){this.events.delete(e.id);continue;}
      if (!e.soundPlayed) {
        e.soundPlayed = true;
        if (enabled && age < 0.2) {
          const sounds = ids.flatMap(
            (id) => this.data.effects[id]?.sounds || [],
          );
          if (sounds.length)
            this.audio.play(
              sounds[(Number.isFinite(e.id)?Math.abs(e.id):Number(String(e.id).split(":").at(-1))||0) % sounds.length],
              e,
              listener,
            );
        }
      }
      const actor = byId.get(e.actor);
      if (!visible(e) && !(actor && visible(actor))) continue;
      let expired = true;
      for (const id of ids) {
        const effect = this.data.effects[id];
        if (!effect || age >= effectDuration(effect)) continue;
        expired = false;
        let point = e,
          angle = e.angle || 0;

        if (e.type === "stun" && actor) point = actor;
        if (e.type === "fire" && e.slot === 0 && actor?.hp > 0) {
          point = actor;
          angle = actor.angle;
        }
        if (e.type === "fire" && e.slot > 0 && actor?.hp > 0) {
          if (e.slot !== 2 && actor.slot !== e.slot) continue;
          point = fireMuzzle(actor,e);
          angle = actor.angle;
        }
        if (
          drawEffect(
            ctx,
            this.data,
            this.images,
            id,
            point.x,
            point.y,
            age,
            angle, TUNING.scale, crowded,
          )
        )
          this.drawn++;
      }
      if (expired) this.events.delete(e.id);
    }
    for (const a of actors) {
      if (!visible(a)) continue;
      const model=unitData(this.data,a),weapon=model.weapons[a.slot];
      if(a.charging&&a.hp>0&&!a.stun&&weapon.chargeEffect){
        const point=muzzlePosition(this.data,a,a.slot,a.renderTime??time);
        const full=a.chargeElapsed>=weapon.chargeSeconds&&weapon.chargeFullEffect;
        const effect=full?weapon.chargeFullEffect:weapon.chargeEffect;
        const age=full?Math.max(0,time-(a.chargeFullAt??time))%effectDuration(this.data.effects[effect]):Math.min(2.999,(a.chargeElapsed||0)/weapon.chargeSeconds*3);
        drawEffect(ctx,this.data,this.images,effect,point.x,point.y-(a.elevation||0),age,a.angle);
      }
      const low = this.data.presentation.lowHp;
      const deadAge = time - a.clipStart;
      const effect =
        a.hp <= 0 && !a.exploded && deadAge < this.data.presentation.deathDelay
          ? this.data.presentation.deathElectricEffect
          : a.hp > 0 &&
              a.hp < unitData(this.data, a).unit.stats.hp * low.threshold
            ? low.effect
            : null;
      if (effect) {
        drawEffect(
          ctx,
          this.data,
          this.images,
          effect,
          a.x,
          a.y,
          time % effectDuration(this.data.effects[effect]),
        );
        this.drawn++;
      }
    }
  }
}

// Battle Operation 2 Protect decal: ten frames, advanced .075 every .01 seconds.
export function drawSpawnProtection(ctx, data, images, actor, time) {
  if (actor.hp <= 0 || !(actor.spawnProtectedUntil > time)) return false;
  const effect = data.effects.Protect_1;
  if (!effect) return false;
  const age = Math.max(0, time - (actor.deployedAt ?? 0)) % effectDuration(effect);
  return drawEffect(ctx,data,images,"Protect_1",actor.x+(actor.entryOffsetX||0),
    actor.y+(actor.entryOffsetY||0)-(actor.elevation||0),age);
}
