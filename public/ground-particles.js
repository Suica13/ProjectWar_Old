import {ObjectPool,expireParticles,trimParticles} from './object-pool.js';
// Two staggered front/rear fans, sampled analytically in world space.
export function particlePoint(p,t){const drag=(1-Math.exp(-2.6*t))/2.6,wave=Math.sin(t*14)*9*Math.exp(-t*3);return{x:p.x+p.vx*drag+Math.cos(p.direction)*wave,y:p.y+p.vy*drag+Math.sin(p.direction)*wave-Math.max(0,p.vz*t-180*t*t)};}
export class GroundParticles {
  constructor(){this.pool=new ObjectPool(1400);this.clear();}
  clear(){for(const p of [...(this.particles||[]),...(this.dust||[]),...(this.bubbles||[])])this.pool.release(p);this.motion=new Map();this.particles=[];this.dust=[];this.bubbles=[];this.serial=0;}
  emit(actor,time,landing,impactSpeed=0){
    let seed=++this.serial;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const strength=landing?Math.min(2.5,Math.max(.75,.75+impactSpeed/80)):1;
    const angle=actor.angle||0,count=landing?4*Math.round(48*Math.sqrt(strength)/4):36;
    for(let i=0;i<count;i++){
      const rear=i%2===1,index=Math.floor(i/2),waveIndex=index%2,arcIndex=Math.floor(index/2),arcCount=count/4;
      const spread=(arcIndex/(arcCount-1)-.5)*Math.PI*.92+(random()-.5)*.08;
      const side=spread<0?-1:1,lateral=side*13,forward=rear?-8:8;
      const direction=angle+(rear?Math.PI:0)+spread,speed=((landing?210:rear?240:155)+random()*45)*strength;
      this.particles.push(Object.assign(this.pool.acquire(),{x:actor.x+(actor.entryOffsetX||0)+Math.cos(angle)*forward-Math.sin(angle)*lateral,y:actor.y+(actor.entryOffsetY||0)+Math.sin(angle)*forward+Math.cos(angle)*lateral,vx:Math.cos(direction)*speed,vy:Math.sin(direction)*speed,direction,directionCos:Math.cos(direction),directionSin:Math.sin(direction),rear,wave:waveIndex,vz:25+random()*45,t:time+waveIndex*.055,life:.38+random()*.22,width:(.7+random()*.9)*1.2*Math.sqrt(strength)}));
    }
    trimParticles(this.particles,640,this.pool);
  }
  emitDust(actor,time){
    let seed=++this.serial;const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const moving=Math.hypot(actor.vx||0,actor.vy||0)>1;
    const angle=moving?Math.atan2(actor.vy,actor.vx):(actor.angle||0);
    for(const side of [-1,1]){
      const lateral=side*(10+random()*8),back=12+random()*10;
      (actor.submerged?this.bubbles:this.dust).push(Object.assign(this.pool.acquire(),{x:actor.x-Math.cos(angle)*back-Math.sin(angle)*lateral,y:actor.y-Math.sin(angle)*back+Math.cos(angle)*lateral,
        vx:-Math.cos(angle)*(12+random()*12)-Math.sin(angle)*side*24,vy:-Math.sin(angle)*(12+random()*12)+Math.cos(angle)*side*24,
        t:time,angle,water:!!actor.overWater,underwater:!!actor.submerged,life:.55+random()*.2,size:17+random()*8}));
    }
    trimParticles(this.dust,750,this.pool);trimParticles(this.bubbles,240,this.pool);
  }
  update(actors,time,enabled=true,visible=()=>true){
    expireParticles(this.dust,time,enabled,this.pool);
    expireParticles(this.bubbles,time,enabled,this.pool);
    expireParticles(this.particles,time,enabled,this.pool);
    const ids=new Set();
    for(const a of actors){ids.add(a.id);const old=this.motion.get(a.id),airborne=!!a.entryActive||(a.elevation||0)>1.01;
      if(enabled&&!a.inSpace&&!a.submerged&&!a.overWater&&old&&a.hp>0&&old.alive&&visible(a)){
        if(!old.airborne&&airborne&&(a.elevation||0)<32)this.emit(a,time,false);
        if(old.airborne&&!airborne)this.emit(a,time,true,Math.max(old.fallSpeed||0,-(old.verticalSpeed||0)));
      }
      let dustAt=old?.dustAt??-Infinity;
      const dusty=enabled&&!a.inSpace&&a.hp>0&&a.boosting&&!a.entryActive&&(a.elevation||0)<=8.01&&visible(a);
      let dustX=old?.dustX??a.x,dustY=old?.dustY??a.y;
      if(dusty){
        const distance=Math.hypot(a.x-dustX,a.y-dustY),elapsed=time-dustAt;
        if(!Number.isFinite(dustAt)||distance>250||elapsed>.2){
          this.emitDust(a,time);dustAt=time;dustX=a.x;dustY=a.y;
        }else if(distance>=28||elapsed>=.11){
          // Fill the travelled segment, rather than stamping isolated clouds per frame.
          const count=Math.min(12,Math.ceil(Math.max(distance/28,elapsed/.11)));
          const vx=distance>1?a.x-dustX:a.vx,vy=distance>1?a.y-dustY:a.vy;
          for(let i=1;i<=count;i++){
            const t=i/count;
            this.emitDust({angle:a.angle,submerged:a.submerged,overWater:a.overWater,x:dustX+(a.x-dustX)*t,y:dustY+(a.y-dustY)*t,vx,vy},dustAt+elapsed*t);
          }
          dustAt=time;dustX=a.x;dustY=a.y;
        }
      }
      if(!dusty)dustAt=-Infinity;
      const height=a.elevation??1,elapsed=time-(old?.time??time),fallSpeed=elapsed>0?Math.max(0,((old?.height??height)-height)/elapsed):0;
      this.motion.set(a.id,{airborne,alive:a.hp>0,dustAt,dustX,dustY,height,time,fallSpeed,verticalSpeed:a.verticalSpeed||0});
    }
    for(const id of this.motion.keys())if(!ids.has(id))this.motion.delete(id);
  }
  draw(ctx,time,visible=()=>true){
    if(this.dust.length||this.bubbles.length){
      if(!this.dustSprite){
        const sprite=document.createElement('canvas');sprite.width=sprite.height=64;
        const c=sprite.getContext('2d'),g=c.createRadialGradient(32,32,0,32,32,32);
        g.addColorStop(0,'rgba(190,177,153,.85)');g.addColorStop(.4,'rgba(173,159,136,.6)');g.addColorStop(1,'rgba(150,140,124,0)');
        c.fillStyle=g;c.fillRect(0,0,64,64);this.dustSprite=sprite;
      }
      ctx.save();
      for(const list of [this.dust,this.bubbles])for(const p of list){
        if(!visible(p))continue;
        const age=time-p.t;if(age<0||age>=p.life)continue;
        const t=age/p.life,size=p.size*(1+t*1.8),drift=(1-Math.exp(-age*2))/2;
        if(p.underwater){
          ctx.save();ctx.translate(p.x+p.vx*drift,p.y+p.vy*drift-age*11);ctx.rotate(p.angle);
          ctx.globalAlpha=Math.min(1,age/.06)*Math.pow(1-t,1.5)*.4;ctx.strokeStyle='#9dcbd3';ctx.lineWidth=1;
          // Small rising bubbles and a broken turbine ring, anchored in world space.
          for(let i=0;i<3;i++){const phase=p.t*19+i*2.1+t*3,r=4+i*3+t*9;ctx.beginPath();ctx.arc(Math.cos(phase)*r-size*.3,Math.sin(phase)*r,1.5+i*.65+t,0,Math.PI*2);ctx.stroke();}
          ctx.globalAlpha*=.45;ctx.beginPath();ctx.ellipse(-size*.3,0,size*.5,size*.32,t*2,0,Math.PI*1.45);ctx.stroke();ctx.restore();continue;
        }
        if(p.water){
          // Pale foam and droplets spread from both sides of the wake, staying in world space.
          ctx.save();ctx.translate(p.x+p.vx*drift,p.y+p.vy*drift);ctx.rotate(p.angle);
          ctx.globalAlpha=Math.min(1,age/.04)*Math.pow(1-t,1.25)*.55;
          ctx.strokeStyle='#c4edf5';ctx.lineWidth=1.8;ctx.beginPath();ctx.ellipse(-size*.25,0,size*.7,size*.55,0,Math.PI*.55,Math.PI*1.45);ctx.stroke();
          ctx.fillStyle='#e3f8ff';
          for(let i=0;i<3;i++){const theta=Math.PI*.65+i*Math.PI*.35,r=size*(.6+t*.5);ctx.beginPath();ctx.arc(Math.cos(theta)*r,Math.sin(theta)*r,1.4*(1-t)+.4,0,Math.PI*2);ctx.fill();}
          ctx.restore();continue;
        }
        ctx.globalAlpha=Math.min(1,age/.04)*Math.pow(1-t,1.25)*.27;
        ctx.save();ctx.translate(p.x+p.vx*drift,p.y+p.vy*drift);ctx.rotate(p.angle);
        ctx.drawImage(this.dustSprite,-size*1.4,-size*.8,size*2.8,size*1.6);ctx.restore();
      }
      ctx.restore();
    }
    if(!this.particles.length)return;
    if(ctx.drawGroundParticles?.(this.particles,time,visible))return;
    ctx.save();ctx.lineCap='round';
    for(const p of this.particles){
      const age=time-p.t;if(age<0||age>=p.life)continue;
      const head=particlePoint(p,age),tail=particlePoint(p,Math.max(0,age-.03));
      ctx.globalAlpha=Math.pow(1-age/p.life,1.3);ctx.strokeStyle=age<p.life*.3?'#fff1ba':'#edaa49';ctx.lineWidth=p.width;
      ctx.beginPath();ctx.moveTo(tail.x,tail.y);ctx.lineTo(head.x,head.y);ctx.stroke();
      ctx.fillStyle='#fff5cc';ctx.fillRect(head.x-p.width*.5,head.y-p.width*.5,p.width,p.width);
    }
    ctx.restore();
  }
}
