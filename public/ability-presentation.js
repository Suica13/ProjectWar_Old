import {setHidden} from './ui-state.js';
import {SYSTEM_FILTER_FRAMES,SYSTEM_FILTER_FPS,drawSystemFilter} from './system-screen-filter.js';
﻿import {systemAbility,flightAbility,SYSTEM_DURATION} from './unit-abilities.js';
export class AbilityPresentation{
 constructor(view){
  this.canvas=document.createElement('canvas');this.canvas.width=1920;this.canvas.height=1080;this.canvas.className='system-overlay';this.ctx=this.canvas.getContext('2d');view.append(this.canvas);
  this.panel=document.createElement('div');this.panel.className='system-status';
  this.label=document.createElement('span');this.bar=document.createElement('div');this.fill=document.createElement('i');this.bar.append(this.fill);this.panel.append(this.label,this.bar);view.append(this.panel);
  this.clear();
 }
 clear(){this.lastFilterKey=null;if(!this.canvas.hidden){this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);this.canvas.hidden=true;}if(!this.panel.hidden)this.panel.hidden=true;}
 draw(data,images,a,time,enabled,worldWidth,worldHeight){
  if(!enabled||!a||a.hp<=0||a.entryActive){this.clear();return;}
  const active=!!a.systemId&&time<a.systemUntil,charging=(a.systemCharge||0)>0;
  if(!active&&!charging){this.clear();return;}
  const spec=systemAbility(data.unit,a),ctx=this.ctx;
  setHidden(this.panel,false);
  this.panel.classList.toggle('active',active);
  const label=active?`${spec?.name||a.systemId} ${Math.ceil(Math.max(0,a.systemUntil-time))}s`:`${spec?.name||'SYSTEM'} START`;
  if(this.label.textContent!==label)this.label.textContent=label;
  const fraction=active?Math.max(0,Math.min(1,(a.systemUntil-time)/(spec?.duration||SYSTEM_DURATION))):(a.systemCharge||0);
  this.fill.style.transform='scaleX('+fraction+')';
  const red=active&&spec?.type==='overdrive';setHidden(this.canvas,!red);
  if(!red)return;
  const width=Math.max(1,Math.round(worldWidth??this.canvas.parentElement.clientWidth));
  const height=Math.max(1,Math.round(worldHeight??this.canvas.parentElement.clientHeight));
  if(this.canvas.width!==width||this.canvas.height!==height){this.canvas.width=width;this.canvas.height=height;}
  const age=Math.max(0,time-a.systemStartedAt),frame=Math.floor(age*SYSTEM_FILTER_FPS)%SYSTEM_FILTER_FRAMES.length;
  const effect=data.effects[spec.effect],image=effect&&images['effects/'+effect.texture];
  const startup=!!image&&age<effect.duration;
  const filter=images[SYSTEM_FILTER_FRAMES[frame]],key=`${a.id}:${a.systemId}:${a.systemStartedAt}:${width}:${height}:${frame}:${!!filter}`;
  if(!startup&&this.lastFilterKey===key)return;
  this.lastFilterKey=startup?null:key;
  ctx.clearRect(0,0,width,height);
  if(filter)drawSystemFilter(ctx,filter,width,height);
  if(image&&age<effect.duration){const frame=Math.min(effect.endFrame,Math.floor(age*effect.fps)),fw=image.width/effect.frames,ratio=Math.min(width*.47/fw,height*.52/image.height);ctx.save();ctx.globalAlpha=Math.min(1,age/.12,(effect.duration-age)/.2);ctx.drawImage(image,frame*fw,0,fw,image.height,width/2-fw*ratio/2,height/2-image.height*ratio/2,fw*ratio,image.height*ratio);ctx.restore();}
 }
}
