import {systemAbility,flightAbility,SYSTEM_DURATION} from './unit-abilities.js';
export class AbilityPresentation{
 constructor(view){
  this.canvas=document.createElement('canvas');this.canvas.width=1920;this.canvas.height=1080;this.canvas.className='system-overlay';this.ctx=this.canvas.getContext('2d');view.append(this.canvas);
  this.panel=document.createElement('div');this.panel.className='system-status';
  this.label=document.createElement('span');this.bar=document.createElement('div');this.fill=document.createElement('i');this.bar.append(this.fill);this.panel.append(this.label,this.bar);view.append(this.panel);
  this.clear();
 }
 clear(){if(!this.canvas.hidden){this.ctx.clearRect(0,0,this.canvas.width,this.canvas.height);this.canvas.hidden=true;}if(!this.panel.hidden)this.panel.hidden=true;}
 draw(data,images,a,time,enabled){
  if(!enabled||!a||a.hp<=0||a.entryActive){this.clear();return;}
  const active=!!a.systemId&&time<a.systemUntil,charging=(a.systemCharge||0)>0;
  if(!active&&!charging){this.clear();return;}
  const spec=systemAbility(data.unit,a),ctx=this.ctx;
  const width=Math.max(1,this.canvas.parentElement.clientWidth),height=Math.max(1,this.canvas.parentElement.clientHeight);
  if(this.canvas.width!==width||this.canvas.height!==height){this.canvas.width=width;this.canvas.height=height;}
  ctx.clearRect(0,0,width,height);
  this.panel.hidden=!active&&!charging;
  this.panel.classList.toggle('active',active);
  this.label.textContent=active?`${spec?.name||a.systemId} ${Math.ceil(Math.max(0,a.systemUntil-time))}s`:`${spec?.name||'SYSTEM'} START`;
  this.fill.style.width=`${100*(active?Math.max(0,(a.systemUntil-time)/SYSTEM_DURATION):(a.systemCharge||0))}%`;
  const red=active&&spec?.type==='overdrive';this.canvas.hidden=!red;
  if(!red)return;
  const age=Math.max(0,time-a.systemStartedAt),alpha=.12+.12*(.5+.5*Math.sin(age*Math.PI*2/1.8));
  ctx.save();ctx.globalAlpha=alpha;
  const g=ctx.createRadialGradient(width/2,height/2,Math.min(width,height)*.35,width/2,height/2,Math.hypot(width,height)/2);g.addColorStop(0,'rgba(200,0,0,0)');g.addColorStop(.65,'rgba(225,12,18,.12)');g.addColorStop(1,'rgba(255,24,34,1)');ctx.fillStyle=g;ctx.fillRect(0,0,width,height);ctx.restore();
  const effect=data.effects[spec.effect],image=effect&&images['effects/'+effect.texture];
  if(image&&age<effect.duration){const frame=Math.min(effect.endFrame,Math.floor(age*effect.fps)),fw=image.width/effect.frames,ratio=Math.min(width*.47/fw,height*.52/image.height);ctx.save();ctx.globalAlpha=Math.min(1,age/.12,(effect.duration-age)/.2);ctx.drawImage(image,frame*fw,0,fw,image.height,width/2-fw*ratio/2,height/2-image.height*ratio/2,fw*ratio,image.height*ratio);ctx.restore();}
 }
}
