
import {assetUrl} from './assets.js';
import {isSubmerged} from './water-map.js';
export const WATER_SOUND={file:'effects/water/EnterWater_1.ogg',volume:.25};
export class WaterEnvironment{
 constructor(){this.states=new Map();this.splashes=[];this.lastTime=0;this.image=null;}
 async load(){this.image=new Image();this.image.src=assetUrl('effects/water/EnterWater_1.png');await this.image.decode();}
 clear(){this.states.clear();this.splashes=[];this.lastTime=0;}
 update(map,actors,time,audio,listener){
 if(time<this.lastTime)this.clear();this.lastTime=time;
 const live=new Set();
 for(const a of actors){live.add(a.id);const wet=isSubmerged(map,a),old=this.states.get(a.id);
 if(old!==undefined&&old!==wet&&a.hp>0){this.splashes.push({x:a.x,y:a.y,t:time});audio?.play(WATER_SOUND,a,listener);}
 this.states.set(a.id,wet);}
 for(const id of this.states.keys())if(!live.has(id))this.states.delete(id);
 this.splashes=this.splashes.filter(p=>time-p.t<.8).slice(-64);
 }
 draw(ctx,time){if(!this.image)return;const fw=this.image.width/4,fh=this.image.height;
 for(const p of this.splashes){const age=time-p.t,frame=Math.min(3,Math.floor(age*5)),size=150*(1-age*.12);
 ctx.save();ctx.globalAlpha=.5*(1-age/.8);ctx.drawImage(this.image,frame*fw,0,fw,fh,p.x-size/2,p.y-size/2,size,size*fh/fw);ctx.restore();}}
 distortCanvas(ctx,time){
 const source=ctx.canvas;if(!this.scene)this.scene=document.createElement('canvas');
 if(this.scene.width!==source.width||this.scene.height!==source.height){this.scene.width=source.width;this.scene.height=source.height;}
 const copy=this.scene.getContext('2d');copy.drawImage(source,0,0);ctx.save();ctx.setTransform(1,0,0,1,0,0);
 for(let y=0;y<source.height;y+=12){const dy=Math.min(12,source.height-y),shift=Math.sin(y/source.height*38+time*1.8)*1.5;ctx.drawImage(this.scene,0,y,source.width,dy,shift,y,source.width,dy);}
 ctx.fillStyle='#13546920';ctx.fillRect(0,0,source.width,source.height);ctx.restore();
 }
 overlay(ctx,time,w,h,wet){if(!wet)return;ctx.save();
 const glow=ctx.createRadialGradient(w/2,h/2,Math.min(w,h)*.28,w/2,h/2,Math.max(w,h)*.65);glow.addColorStop(0,'#123b4900');glow.addColorStop(1,'#09374388');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
 ctx.strokeStyle='#a2dae255';ctx.lineWidth=1.4;
 for(let i=0;i<16;i++){const y=h-((time*28+i*79)%(h+40)),side=i%2,x=side?w-15-(i%4)*13:15+(i%4)*13;ctx.beginPath();ctx.ellipse(x+Math.sin(time+i)*4,y,2+i%3,3+i%4,0,0,Math.PI*2);ctx.stroke();}
 ctx.restore();}
}
