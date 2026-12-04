import {beamMelee} from './melee-blade.js';
import {phaseActive} from './phase-shift.js';
import {exhaustMounts} from './propulsion-mounts.js';
import {transform,actorLocalPose} from './skeleton.js';
import {elevationScale} from './elevation-presentation.js';
import {vehicleFireAngle} from './vehicle-controller.js';
import {meleeEffectPlacement} from './melee-effect-anchor.js';
import {SYSTEM_FILTER_FRAMES} from './system-screen-filter.js';
import {isSubmerged} from './water-map.js';
import {isMeleeSlot} from './weapon-state.js';
import {BoostTrails} from './boost-trails.js';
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
  if(event.type==='critical')return ['Critical_1'];
  if(event.type==='emergencyEvasion')return ['Dodge_1'];
  if(data.battleMap?.environment==='space'&&event.type==='landing')return [];
  if(data.battleMap?.environment==='space'&&event.type==='destroy')return ['Explosion_Space_1'];
  const submerged=isSubmerged(data.battleMap,event);
  data = unitData(data, event);
  if(submerged&&(event.type==='destroy'||event.type==='buildingDestroyed'||event.type==='hit'&&/Explosion/i.test(event.effect||'')))return ['Explosion_Water_1'];
  if(event.type==='systemStart'){const spec=data.unit.abilities?.find(a=>a.id===event.ability);return spec&&spec.type!=='overdrive'?[spec.effect]:[];}
  if(event.type==='transformToggle')return data.unit.abilities?.filter(a=>a.type==='transform').map(a=>a.effect)||[];
  if(event.type==='flightToggle')return data.unit.abilities?.filter(a=>a.type==='flight').map(a=>a.effect)||[];
  if(event.type==='meleeClashWin')return ['MeleeClash_SuccessFlash'];
  if(event.type==='meleeStart')return beamMelee(data.weapons[event.slot])?[]:data.weapons[event.slot]?.startEffects||[];
  if (event.type === "boostStart") return ["Boost_Start"];
  if (event.type === "fire") {
    const w = event.skill ? data.skills[0] : data.weapons[event.slot];
    if(beamMelee(w))return [];
    return event.skill || isMeleeSlot(data,event.slot)
      ? (event.counter?w.counter?.stage:w.combos?.[event.comboIndex || 0])?.swingEffects ||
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
// Head-mounted guns use their animated muzzle directly, without body-relative FX offsets.
export function headMuzzleEffectPlacement(model,actor,slot,barrel,time){
 const w=model.weapons[slot],raw=w?.muzzle;
 const mount=raw?.mounts?.[(barrel||0)%raw.mounts.length]||raw;
 if(mount?.bone!=='Head'||mount.layer)return null;
 const pose=actorLocalPose(model,actor,time),head=transform(model.unit,{bone:'Head'},actor.angle,pose);
 return {angle:head.rotation-Math.PI/2,scale:TUNING.scale*elevationScale(actor)*.5,anchored:true};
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
      if(w.projectile.phaseTexture)files.add(w.projectile.phaseTexture.replace("../../", ""));
      if (w.projectile.trail) files.add(w.projectile.trail.texture);
    }
  for(const file of SYSTEM_FILTER_FRAMES)files.add(file);
  const images = {};
  await Promise.all(
    [...files].map(async (file) => {
      const img = new Image();
      img.src = assetUrl(file);
      await img.decode();
      images[file] = img;
    }),
  );
  // Decode and bake shooting halos during asset loading, never during a burst.
  for(const [id,effect] of Object.entries(data.effects))if(/Beam_Fire|MG_Fire|BZ_Fire/.test(id)&&!effect.noGlow){
    const image=images['effects/'+effect.texture];if(!image)continue;
    const radius=shootingHaloRadius(effect.scaleFrom),color=effectHaloColor(id);
    for(let frame=effect.startFrame;frame<=effect.endFrame;frame++)haloFrame(image,frame,image.width/effect.frames,image.height,radius,color);
  }
  for(const model of [data,...Object.values(data.roster||{})])for(const w of model.weapons)if(w.projectile?.trail?.kind==='beam'){
    const image=images[w.projectile.texture.replace('../../','')];if(image)for(let frame=0;frame<(w.projectile.frames||1);frame++)beamProjectileHalo(image,w.projectile,frame);
  }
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
  const key = [frame,width,height,radius,color].join("/");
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
function effectHaloColor(id){return /Pink/.test(id)?'#ff83cf66':/Yellow/.test(id)?'#ffe57966':/Cqb_Hit/.test(id)?'#fff1b740':'#ffd38a66';}
// A halo belongs to the sprite, not the camera. Zoom scales the baked halo too.
function shootingHaloRadius(scale){return Math.min(20,Math.max(1,Math.round(6/Math.max(.1,TUNING.scale*scale))));}
function beamProjectileHalo(image,config,frame=0){const radius=Math.min(20,Math.max(1,Math.round(config.trail.glow*.4/Math.max(.1,TUNING.scale*config.scale))));return {tile:haloFrame(image,frame,image.width/(config.frames||1),image.height,radius,config.trail.color+'66'),pad:radius*2};}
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
  anchored = false,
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
  const forward = anchored?0:effect.offset.y + effect.drift * age,
    lateral = anchored?0:effect.offset.x;
  ctx.save();
  ctx.translate(
    x + (Math.cos(angle) * forward - Math.sin(angle) * lateral) * scale,
    y + (Math.sin(angle) * forward + Math.cos(angle) * lateral) * scale,
  );
  ctx.rotate(angle + ((effect.rotation + 90) * Math.PI) / 180);
  ctx.scale(effect.mirrorX ? -size : size, size);
  if(anchored&&effect.originX!=null)ctx.translate(width*(.5-effect.originX),0);
  ctx.globalAlpha *= effect.alpha;
  if(effect.hueRotate)ctx.filter = `hue-rotate(${effect.hueRotate}deg)`;
  if (!effect.noGlow && /Cqb_(Fire|Hit)|Beam_Fire|MG_Fire|BZ_Fire/.test(id)) {
    ctx.shadowColor = effectHaloColor(id);
    const blur = /Cqb_Hit/.test(id) ? 4 : 6;
    if (typeof document !== "undefined" && ctx.getTransform) {
      const transform = ctx.getTransform();
      const radius = /Beam_Fire|MG_Fire|BZ_Fire/.test(id)?shootingHaloRadius(effect.scaleFrom):Math.min(20,Math.max(1,Math.round(blur/Math.max(.1,Math.hypot(transform.a,transform.b)))));
      const tile = haloFrame(image,frame,width,height,radius,ctx.shadowColor);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tile,-width/2-radius*2,-height/2-radius*2);
      ctx.restore();
      return true;
    }
    ctx.shadowBlur = blur;
    ctx.globalCompositeOperation = "source-over";
  }
  if(effect.crossFade){
    const next=frame>=effect.endFrame?effect.startFrame:frame+1,t=(age*effect.fps)%1,alpha=ctx.globalAlpha;
    ctx.imageSmoothingEnabled=true;ctx.globalAlpha=alpha*(1-t);ctx.drawImage(image,frame*width,0,width,height,-width/2,-height/2,width,height);
    ctx.globalAlpha=alpha*t;ctx.drawImage(image,next*width,0,width,height,-width/2,-height/2,width,height);ctx.restore();return true;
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
  if(p.artillery&&(p.flightRemaining||0)>.75)return;
  data = unitData(data, p);
  if(data.weapons[p.slot].projectile?.tether)return; // Attached tip is rendered with its extending/retracting cable.
  if(p.flame){const spec=data.weapons[p.slot].flame,e=data.effects[spec.effect];drawEffect(ctx,data,images,spec.effect,p.x,p.y-(p.elevation||0),Math.max(0,spec.duration-p.life+elapsed)%effectDuration(e),p.angle);return;}
  const config = data.weapons[p.slot].projectile,
    img = images[config.texture.replace("../../", "")];
  const distance = Math.min(elapsed, p.life) * p.speed + (config.forwardOffset || 0) * TUNING.scale;
  ctx.save();
  ctx.translate(p.x + Math.cos(p.angle) * distance,p.y + Math.sin(p.angle) * distance-(p.artillery?Math.max(0,p.flightRemaining||0)*700:p.elevation||0));
  ctx.rotate(p.angle + Math.PI / 2 + (((config.rotation || 0)+(config.spinDegreesPerSecond||0)*((p.maxLife??data.weapons[p.slot].tuning.lifetime??0)-p.life+elapsed)) * Math.PI) / 180);
  if (config.trail?.kind === "beam") {
    ctx.shadowColor = config.trail.color + "66";
    ctx.shadowBlur = 0;
    ctx.globalCompositeOperation = "source-over";
  }
  if (config.tracer && !config.trail) {
    ctx.strokeStyle = "#ffe8aa";
    ctx.lineWidth = 4;
    ctx.shadowColor = "#ffbb55";
    ctx.shadowBlur = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, Math.min(65, p.speed * 0.035));
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.scale(TUNING.scale * config.scale, TUNING.scale * config.scale * (config.lengthScale ?? 1));
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha *= config.alpha ?? 1;
  const frames=config.frames||1,fw=img.width/frames,frame=Math.floor(Math.max(0,(data.weapons[p.slot].tuning.lifetime||0)-p.life+elapsed)*(config.frameFps||0))%frames;
  if(config.trail?.kind==='beam'){const {tile,pad}=beamProjectileHalo(img,config,frame);ctx.drawImage(tile,-fw/2-pad,-img.height/2-pad);}
  else ctx.drawImage(img,frame*fw,0,fw,img.height,-fw/2,-img.height/2,fw,img.height);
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
    this.particles = new GroundParticles();this.boostTrails=new BoostTrails();
  }
  ingest(events, time, listener, enabled) {
    for (const e of events)
      if (!this.seen.has(e.id)) {
        this.seen.set(e.id, time);
        if(enabled&&time-e.t<.5&&['meleeClash','meleeClashWin','meleeClashDraw'].includes(e.type))
          this.audio.play(this.data.audio[e.type],e,listener);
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
          (e.type === "kill" || e.type === "capture") &&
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
        if(enabled&&time-e.t<.5&&['systemStart','flightToggle','transformToggle'].includes(e.type)){
          const spec=unitData(this.data,e).unit.abilities?.find(a=>e.type==='systemStart'?a.id===e.ability:a.type===(e.type==='transformToggle'?'transform':'flight'));
          this.audio.play(spec?.sound,e,listener,1,false,'system');
        }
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
  clearMotion(){this.particles.clear();this.boostTrails.clear();}
  updateMotion(actors,time,visible=()=>true){this.particles.update(actors,time,settings.particles,visible);}
  drawGround(ctx,actors,time,visible=()=>true){
    this.updateMotion(actors,time,visible);this.particles.draw(ctx,time,visible);this.boostTrails.update(this.data,actors,time,settings.particles,visible);this.boostTrails.draw(ctx,time);
    for(const a of actors)if(a.hp>0&&(a.flying||a.systemId&&unitData(this.data,a).unit.abilities?.some(s=>s.id===a.systemId&&s.type==='overdrive'))&&visible(a)){ctx.save();ctx.globalAlpha*=isSubmerged(this.data.battleMap,a)?.64:1;
      if(a.systemId&&unitData(this.data,a).unit.abilities?.find(s=>s.id===a.systemId)?.type==='overdrive'){
        const e=this.data.effects.System_Red_Bot;drawEffect(ctx,this.data,this.images,'System_Red_Bot',a.x,a.y-(a.elevation||0),(time-a.systemStartedAt)%e.duration,a.angle);
      }
      if(a.flying&&['MS_07H','MS_07H8'].includes(a.unitId)){const e=this.data.effects.Flight_Hover;drawEffect(ctx,this.data,this.images,'Flight_Hover',a.x,a.y,time%e.duration,a.angle);}ctx.restore();
    }
  }
  draw(ctx, actors, time, listener, enabled, visible = () => true, crowded = false) {
    for(const a of actors)if(a.hp>0&&a.systemId&&visible(a)&&unitData(this.data,a).unit.abilities?.find(s=>s.id===a.systemId)?.type==='overdrive'){
      ctx.save();ctx.globalAlpha*=isSubmerged(this.data.battleMap,a)?.64:1;const e=this.data.effects.System_Red_Top;drawEffect(ctx,this.data,this.images,'System_Red_Top',a.x,a.y-(a.elevation||0),(time-a.systemStartedAt)%e.duration,a.angle);ctx.restore();
    }
    this.smoke.update(this.data,actors.filter(visible),time);
    this.smoke.draw(ctx,time);
    this.drawn = 0;
    let byId;
    if(this.events.size){byId=new Map();for(const actor of actors)byId.set(actor.id,actor);}
    const muzzles=new Map();
    const fireMuzzle=(actor,e)=>{
      const key=`${actor.id}:${e.slot}:${e.primaryBarrel??e.barrel??0}`;
      if(!muzzles.has(key)){
        const ammo=[...actor.ammo];ammo[2]=e.barrel;
        const point=muzzlePosition(this.data,Object.assign(Object.create(actor),{ammo,shotBarrels:{...actor.shotBarrels,[e.slot]:e.primaryBarrel},secondaryBarrel:e.barrel,primaryBarrel:e.primaryBarrel}),e.slot,actor.renderTime??time);
        point.y-=actor.elevation||0;muzzles.set(key,point);
      }
      return muzzles.get(key);
    };
    for (const e of this.events.values()) {
      const ids = e.effectIds ??= eventEffects(this.data, e);
      const delay = e.type === "destroy" && !e.immediate ? this.data.presentation.deathDelay : 0,
        age = time - e.t - delay;
      if (age < 0) continue;
      const tetherWeapon=e.type==='fire'?unitData(this.data,e).weapons[e.slot]:null;
      const tether=tetherWeapon?.projectile?.tether,owner=byId.get(e.actor);
      const extension=tether?tetherWeapon.tuning.range/tetherWeapon.tuning.speed:0;
      const tetherActive=tether&&owner?.hp>0&&age<extension+tether.hold+tether.retract;
      if(tetherActive&&visible(owner)){
        const start=muzzlePosition(this.data,owner,e.slot,owner.renderTime??time);start.y-=owner.elevation||0;
        const reach=tetherWeapon.tuning.range*Math.min(1,age/extension)*Math.min(1,(extension+tether.hold+tether.retract-age)/tether.retract);
        const x=e.x+Math.cos(e.angle)*reach,y=e.y-(e.elevation||0)+Math.sin(e.angle)*reach;
        ctx.save();ctx.strokeStyle=tether.color;ctx.lineWidth=tether.width*TUNING.scale;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.lineTo(x,y);ctx.stroke();
        const tip=this.images[(tetherWeapon.projectile.phaseTexture&&phaseActive(unitData(this.data,owner).unit,owner)?tetherWeapon.projectile.phaseTexture:tetherWeapon.projectile.texture).replace('../../','')];if(tip){ctx.translate(x,y);ctx.rotate(e.angle+Math.PI/2);ctx.scale(TUNING.scale*(tetherWeapon.projectile.scale||1),TUNING.scale*(tetherWeapon.projectile.scale||1));ctx.drawImage(tip,-tip.width/2,-tip.height/2);}ctx.restore();
      }
      if(!tetherActive&&!ids.some(id=>this.data.effects[id]&&age<effectDuration(this.data.effects[id]))){this.events.delete(e.id);continue;}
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
      let expired = !tetherActive;
      for (const id of ids) {
        const effect = this.data.effects[id];
        if (!effect || age >= effectDuration(effect)) continue;
        expired = false;
        if(e.type==='boostStart'&&actor&&['aircraft','ship'].includes(unitData(this.data,actor).unit.vehicleController?.type))continue;
        if(e.type==='boostStart'&&actor&&unitData(this.data,actor).unit.vehicleController){
          const model=unitData(this.data,actor),pose=actorLocalPose(model,actor,time),size=TUNING.scale*elevationScale(actor);
          for(const nozzle of exhaustMounts(model.unit)){
            const mount=transform(model.unit,{bone:'Body',offset:nozzle},actor.angle,pose);
            drawEffect(ctx,this.data,this.images,id,actor.x+mount.x*size,actor.y+mount.y*size-(actor.elevation||0),age,mount.rotation-Math.PI/2,size*(nozzle.size||1),crowded,true);
          }continue;
        }
        let point = e,
          angle = e.angle || 0,anchorScale=TUNING.scale,anchored=false;

        // Death events retain their world position after the wreck moves or respawns.
        if(e.type==='destroy'&&this.data.battleMap?.environment==='space')point={x:e.x+(e.entryOffsetX||0),y:e.y+(e.entryOffsetY||0)-(e.elevation||0)};
        if (e.type==='stun' && actor) point = actor;
        if(e.type==='emergencyEvasion'){angle=0;if(actor)point={x:actor.x,y:actor.y-(actor.elevation||0)};}
        if((e.type==='meleeStart'||e.type==='meleeClashWin')&&actor?.hp>0){point={x:actor.x+(actor.entryOffsetX||0),y:actor.y+(actor.entryOffsetY||0)-(actor.elevation||0)};angle=0;}
        if (e.type === "fire" && (e.skill || isMeleeSlot(unitData(this.data,e),e.slot)) && actor?.hp > 0) {
          point = e.counter?{x:actor.x+(actor.entryOffsetX||0),y:actor.y+(actor.entryOffsetY||0)-(actor.elevation||0)}:actor;
          angle = actor.angle;
          const model=unitData(this.data,actor);
          // Never apply the old body-relative offset a second time at the weapon mount.
          if(!e.skill&&['weapon','foot'].includes(model.weapons[e.slot]?.swingAnchor)){
           if(actor.attack?.slot!==e.slot||actor.attack?.comboIndex!==(e.comboIndex||0))continue;
           point=meleeEffectPlacement(model,actor,e,id,actor.renderTime??time,effect);angle=point.angle;anchorScale=point.scale;anchored=true;
          }else point={x:actor.x+(actor.entryOffsetX||0),y:actor.y+(actor.entryOffsetY||0)-(actor.elevation||0)};
        }
        if (e.type === "fire" && !e.skill && !isMeleeSlot(unitData(this.data,e),e.slot) && actor?.hp > 0) {
          if (!e.secondary && e.slot !== 2 && actor.slot !== e.slot) continue;
          point = fireMuzzle(actor,e);
          const model=unitData(this.data,actor);angle = vehicleFireAngle(model.unit,{...actor,shotBarrels:{...actor.shotBarrels,[e.slot]:e.primaryBarrel}},model.weapons[e.slot],e.slot);
          const head=headMuzzleEffectPlacement(model,actor,e.slot,e.primaryBarrel,actor.renderTime??time);
          if(head){angle=head.angle;anchorScale=head.scale;anchored=head.anchored;}
        }
        ctx.save();ctx.globalAlpha*=isSubmerged(this.data.battleMap,actor||e)?.64:1;
        if (
          drawEffect(
            ctx,
            this.data,
            this.images,
            id,
            point.x,
            point.y,
            age,
            angle, anchorScale, crowded, anchored,
          )
        )
          this.drawn++;
        ctx.restore();
      }
      if (expired) this.events.delete(e.id);
    }
    for (const a of actors) {
      if (!visible(a)) continue;
      const model=unitData(this.data,a),low=this.data.presentation.lowHp;
      const electric=a.hp<=0&&!a.exploded&&time-a.clipStart<this.data.presentation.deathDelay;
      const lowEffect=a.hp>0&&a.hp<model.unit.stats.hp*low.threshold;
      const overboost=a.systemId&&model.unit.abilities?.find(s=>s.id===a.systemId)?.type==='overboost';
      if(!electric&&!lowEffect&&!(a.hp>0&&(a.charging||a.secondaryCharging||a.burnUntil>time||overboost||a.stun==='stun')))continue;
      ctx.save();ctx.globalAlpha*=isSubmerged(this.data.battleMap,a)?.64:1;
      for(const secondary of [false,true]){
       const slot=secondary?a.secondarySlot:a.slot,weapon=model.weapons[slot],charging=secondary?a.secondaryCharging:a.charging,elapsed=secondary?a.secondaryChargeElapsed:a.chargeElapsed,fullAt=secondary?a.secondaryChargeFullAt:a.chargeFullAt;
       if(charging&&a.hp>0&&!a.stun&&weapon?.chargeEffect){
        const point=muzzlePosition(this.data,a,slot,a.renderTime??time),full=elapsed>=weapon.chargeSeconds&&weapon.chargeFullEffect,effect=full?weapon.chargeFullEffect:weapon.chargeEffect;
        const age=full?Math.max(0,time-(fullAt??time))%effectDuration(this.data.effects[effect]):Math.min(2.999,(elapsed||0)/weapon.chargeSeconds*3);
        drawEffect(ctx,this.data,this.images,effect,point.x,point.y-(a.elevation||0),age,vehicleFireAngle(model.unit,a,weapon,slot));
       }
      }

      if(a.hp>0&&(a.burnUntil>time||overboost))drawEffect(ctx,this.data,this.images,'Burned_1',a.x,a.y-(a.elevation||0),(time*.5)%effectDuration(this.data.effects.Burned_1));
      if(a.hp>0&&a.stun==='stun')drawEffect(ctx,this.data,this.images,'Stun_1',a.x,a.y-(a.elevation||0),time%effectDuration(this.data.effects.Stun_1));
      const effect=electric?this.data.presentation.deathElectricEffect:lowEffect?low.effect:null;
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
      ctx.restore();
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
