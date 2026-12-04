import {isTankUnit,isHoverUnit,isZeonWalker,TANK_SOUND} from './movement-profile.js';
import {WATER_SOUND} from './water-environment.js';
import { volume } from "./settings.js";
import { unitData } from "./catalog.js";
import { locomotionKey } from "./animation-state.js";
import { assetUrl } from "./assets.js";
const footstepContacts=new WeakMap();
function clipContacts(clip,cycle,fallback){if(!clip?.events?.length)return fallback;let contacts=footstepContacts.get(clip);if(!contacts){contacts=clip.events.filter(e=>e.name==='PlayFootstep').map(e=>clip.reverse?(cycle-e.time)%cycle:e.time).sort((a,b)=>a-b);footstepContacts.set(clip,contacts);}return contacts;}
export function audioPath(file) {
  return assetUrl(file);
}
export class BattleAudio {
  constructor(data) {
    this.data = data;this.data.audio.tankMovement=TANK_SOUND;
    Object.assign(this.data.audio,{
      meleeClash:{file:'sounds/Cqb_Hit_1.ogg',volume:.45},
      meleeClashLoop:{file:'sounds/Stun_1.ogg',volume:.22},
      meleeClashWin:{...data.audio.chargeReady,file:'sounds/MeleeSuppressionSuccess.wav'},
      meleeClashDraw:{file:'sounds/Daze_1.ogg',volume:.45},
    });
    this.voices=new Set();this.nodePool=[];this.recentSounds=new Map();this.droppedVoices=0;
    this.clashLoops=new Map();
    this.context = null;
    this.buffers = new Map();
    this.steps = new Map();
    this.loops = new Map();
    this.errors = [];
    this.counts = {
      footsteps: 0,
      landings: 0,
      shots: 0,
      impacts: 0,
      dryFire: 0,
      reloadStart: 0,
      reloadEnd: 0,
    };
  }
  async unlock() {
    if (this.context) {
      await this.context.resume();
      return;
    }
    this.context = new AudioContext();
    this.worldFilter=this.context.createBiquadFilter();this.worldFilter.type='lowpass';this.worldFilter.frequency.value=this.underwater?850:22000;this.worldFilter.Q.value=.6;this.worldFilter.connect(this.context.destination);
    await this.context.resume();
    const sounds = [WATER_SOUND,
      ...Object.values(this.data.audio),
      ...[this.data, ...Object.values(this.data.roster || {})]
        .flatMap((d) => [...d.weapons, ...(d.skills || []),...(d.unit.abilities||[])])
        .map((w) => w.sound)
        .filter(Boolean),
      ...Object.values(this.data.effects).flatMap((e) => e.sounds || []),
    ];
    await Promise.all(
      [...new Set(sounds.map((s) => s.file))].map(async (file) => {
        const url = audioPath(file);
        try {
          const r = await fetch(url);
          if (!r.ok) throw Error(url);
          this.buffers.set(
            url,
            await this.context.decodeAudioData(await r.arrayBuffer()),
          );
        } catch (e) {
          this.errors.push(String(e));
        }
      }),
    );
  }
  notifyChat() {
    if (!this.context || this.context.state !== "running") return;
    const now = this.context.currentTime;
    // A brief two-note communication chime, governed by the existing SFX volume.
    for (const [delay, frequency] of [[0, 660], [.09, 880]]) {
      const oscillator = this.context.createOscillator(), gain = this.context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, now+delay);
      gain.gain.linearRampToValueAtTime(.07*volume("sfx"), now+delay+.012);
      gain.gain.exponentialRampToValueAtTime(.0001, now+delay+.14);
      oscillator.connect(gain).connect(this.context.destination);
      oscillator.start(now+delay); oscillator.stop(now+delay+.15);
      oscillator.onended=()=>{oscillator.disconnect();gain.disconnect()};
    }
    this.counts.chat = (this.counts.chat || 0) + 1;
  }
  setUnderwater(wet){wet=!!wet;if(this.underwater===wet)return;this.underwater=wet;if(this.worldFilter)this.worldFilter.frequency.setTargetAtTime(wet?850:22000,this.context.currentTime,.12);}
  play(sound, point, listener, multiplier = 1, loop = false, channel = 'world') {
    if(this.data.battleMap?.environment==='space'&&sound===this.data.audio.landing)return null;
    if (!this.context || this.context.state !== "running" || !sound)
      return null;
    const buffer = this.buffers.get(audioPath(sound.file));
    if (!buffer) return null;
    const distance = listener
      ? Math.hypot(point.x - listener.x, point.y - listener.y)
      : 0;
    if (distance > 1500) return null;
    const systemSound=['warning','kill','empty','chargeReady','missileLockReady','meleeClash','meleeClashWin','meleeClashDraw'].some(key=>sound===this.data.audio[key]);
    const bypass=systemSound||['system','voice','cv','music'].includes(sound.channel||channel);
    const own=!listener||point?.id===listener.id||point?.actor===listener.id;
    const loudness = Math.min(
      1,
      ((sound.volume ?? 0.5) *
        multiplier *
        volume(
          /Foot|Landing/.test(sound.file)
            ? "footsteps"
            : /Boost/.test(sound.file)
              ? "propulsion"
              : "sfx",
        )) /
        (1 + (distance / 650) ** 2),
    );
    if(loudness<=.001)return null;
    const now=this.context.currentTime;
    if(!own&&!bypass){
      const key=sound.file+':'+Math.floor((point.x||0)/300)+':'+Math.floor((point.y||0)/300);
      const last=this.recentSounds.get(key)??-Infinity;
      if(this.voices.size>=32||!loop&&now-last<.04){this.droppedVoices++;return null;}
      this.recentSounds.set(key,now);if(this.recentSounds.size>256)this.recentSounds.delete(this.recentSounds.keys().next().value);
    }
    const source=this.context.createBufferSource(),nodes=this.nodePool.pop(),gain=nodes?.gain||this.context.createGain(),pan=nodes?.pan||this.context.createStereoPanner();
    gain.gain.cancelScheduledValues(now);pan.pan.cancelScheduledValues(now);gain.gain.value=loudness;
    source.buffer=buffer;source.loop=loop;
    pan.pan.value = listener
      ? Math.max(-0.85, Math.min(0.85, (point.x - listener.x) / 900))
      : 0;
    source.connect(gain).connect(pan).connect(bypass?this.context.destination:this.worldFilter||this.context.destination);
    source.start();
    if (sound === this.data.audio.reloadStart) this.counts.reloadStart++;
    else if (sound === this.data.audio.reloadEnd) this.counts.reloadEnd++;
    else if (/Landing/.test(sound.file)) this.counts.landings++;
    else if (/Foot/.test(sound.file)) this.counts.footsteps++;
    else if (/Hit|Dead/.test(sound.file)) this.counts.impacts++;
    else this.counts.shots++;
    const voice = {
      source,
      gain,
      pan,
      stopped: false,
      stop: () => {
        if (voice.stopped) return;
        voice.stopped = true;
        gain.gain.setTargetAtTime(0, this.context.currentTime, 0.015);
        source.stop(this.context.currentTime + 0.06);
      },
    };
    this.voices.add(voice);
    source.onended = () => {
      voice.stopped=true;this.voices.delete(voice);
      source.disconnect();
      gain.disconnect();
      pan.disconnect();if(this.nodePool.length<48)this.nodePool.push({gain,pan});
    };
    return voice;
  }
  dryFire() {
    if (this.play(this.data.audio.empty, { x: 0, y: 0 }, null))
      this.counts.dryFire++;
  }
  update(actors, listener, time, enabled) {
    const activeClashes=new Set();
    for(const a of actors){
      const c=a.clash;if(!enabled||!c||activeClashes.has(c.id)||a.hp<=0||a.stun)continue;
      const other=actors.find(b=>b.id===c.other);if(!other?.clash||other.clash.id!==c.id||other.hp<=0||other.stun)continue;
      const point={x:a.x+c.contactX,y:a.y+c.contactY},distance=listener?Math.hypot(point.x-listener.x,point.y-listener.y):0;
      if(distance>1500)continue;activeClashes.add(c.id);
      if(!this.clashLoops.has(c.id)){const voice=this.play(this.data.audio.meleeClashLoop,point,listener,1,true);if(voice)this.clashLoops.set(c.id,voice);}
      const voice=this.clashLoops.get(c.id);
      if(voice&&this.context&&time>=(voice.mixAt??-Infinity)){voice.mixAt=time+1/30;voice.gain.gain.setTargetAtTime(this.data.audio.meleeClashLoop.volume*volume('sfx')/(1+(distance/650)**2),this.context.currentTime,.03);voice.pan.pan.setTargetAtTime(listener?Math.max(-.85,Math.min(.85,(point.x-listener.x)/900)):0,this.context.currentTime,.03);}
    }
    for(const [id,voice]of this.clashLoops)if(!activeClashes.has(id)){voice.stop();this.clashLoops.delete(id);}
    const threatened =
      enabled &&
      listener?.hp > 0 &&
      actors.some(
        (a) => a.hp > 0 && a.team !== listener.team && a.lock === listener.id,
      );
    if (threatened && time - (this.lastWarning ?? -Infinity) >= 4) {
      this.play(this.data.audio.warning, listener, listener);
      this.lastWarning = time;
    }
    this.wasThreatened = threatened;
    const active = new Set();
    for (const a of actors) {
      active.add(a.id);
      if(!enabled||!a.moving||a.hp<=0||(listener&&Math.hypot(a.x-listener.x,a.y-listener.y)>1500)){
        this.steps.get(a.id)?.voice?.stop();this.steps.delete(a.id);this.loops.get(a.id)?.stop();this.loops.delete(a.id);continue;
      }
      const model=unitData(this.data,a),space=a.inSpace||this.data.battleMap?.environment==='space',tank=isTankUnit(model.unit),hover=isHoverUnit(model.unit);
      const walking = model.unit.vehicleController?.type!=='ship'&&!space&&!hover&&!a.flying && enabled && a.hp > 0 && a.moving && !a.boosting;
      const previous = this.steps.get(a.id);
      if (walking) {
        const clip =
          this.data.unit.rig?.version === 1
            ? null
            : this.data.runtimeAnimations?.[locomotionKey(a)];
        const cycle =
            (tank?.6:clip?.duration) ||
            unitData(this.data, a).animations.OnMovingWalk.duration,
          elapsed = Math.max(0, (a.renderTime ?? time) - a.walkStart);
        const contacts=tank?[0]:clipContacts(clip,cycle,this.data.audio.footstep.contacts);
        const serial =
          Math.floor(elapsed / cycle) * contacts.length +
          contactCount(contacts,elapsed % cycle);
        if (
          previous &&
          previous.start === a.walkStart &&
          serial > previous.serial &&
          (!clip || time - (previous.lastSound ?? -10) >= 0.6)
        ) {
          previous.voice?.stop();
          const voice = this.play(
            tank?TANK_SOUND:isZeonWalker(model.unit)?this.data.audio.zakuFootstep:this.data.audio.footstep,
            a,
            listener,
            a.id === listener?.id
              ? 1
              : this.data.audio.footstep.remoteVolumeMultiplier,
          );
          this.steps.set(a.id, {
            start: a.walkStart,
            serial,
            voice,
            lastSound: time,
          });
        } else if (!previous || previous.start !== a.walkStart)
          this.steps.set(a.id, { start: a.walkStart, serial });
      } else if (previous) {
        previous.voice?.stop();
        this.steps.delete(a.id);
      }
      if (enabled && a.hp > 0 && a.moving && (!listener||Math.hypot(a.x-listener.x,a.y-listener.y)<=1500) && (space ? a.boosting : a.flying || (a.boosting || hover) && a.moving)) {
        if (!this.loops.has(a.id)) {
          const voice = this.play(
            this.data.audio.boost,
            a,
            listener,
            0.35,
            true,
          );
          if (voice) this.loops.set(a.id, voice);
        }
        const voice = this.loops.get(a.id);
        if (voice && listener && this.context && time >= (voice.mixAt ?? -Infinity)) {
          voice.mixAt = time + 1/30;
          const distance = Math.hypot(a.x - listener.x, a.y - listener.y);
          voice.gain.gain.setTargetAtTime(
            (this.data.audio.boost.volume * (space?.23:.35) * volume("propulsion")) /
              (1 + (distance / 650) ** 2),
            this.context.currentTime,
            0.03,
          );
          voice.pan.pan.setTargetAtTime(
            Math.max(-0.85, Math.min(0.85, (a.x - listener.x) / 900)),
            this.context.currentTime,
            0.03,
          );
        }
      } else {
        this.loops.get(a.id)?.stop();
        this.loops.delete(a.id);
      }
    }
    for (const [id, step] of this.steps)
      if (!active.has(id)) {
        step.voice?.stop();
        this.steps.delete(id);
      }
    for (const [id, voice] of this.loops)
      if (!active.has(id)) {
        voice.stop();
        this.loops.delete(id);
      }
  }
  silence() {
    for(const voice of this.voices)voice.stop();this.recentSounds.clear();
    this.lastWarning = undefined;
    this.wasThreatened = false;
    for (const s of this.steps.values()) s.voice?.stop();
    for (const v of this.loops.values()) v.stop();
    for(const voice of this.clashLoops.values())voice.stop();
    this.clashLoops.clear();
    this.steps.clear();
    this.loops.clear();
  }
}

function contactCount(contacts,phase){let count=0;for(const t of contacts)if(phase>=t)count++;return count;}
