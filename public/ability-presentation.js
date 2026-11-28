import {systemAbility,flightAbility,SYSTEM_DURATION} from './unit-abilities.js';
export class AbilityPresentation{
 constructor(view){
  this.canvas=document.createElement('canvas');this.canvas.width=1920;this.canvas.height=1080;this.canvas.className='system-overlay';this.ctx=this.canvas.getContext('2d');view.append(this.canvas);
  this.panel=document.createElement('div');this.panel.className='system-status';
  this.label=document.createElement('span');this.bar=document.createElement('div');this.fill=document.createElement('i');this.bar.append(this.fill);this.panel.append(this.label,this.bar);view.append(this.panel);
  this.clear();
 }
 clear(){this.canvas.hidden=true;this.panel.hidden=true;this.ctx.clearRect(0,0,1920,1080);}
 draw(data,images,a,time,enabled){
  if(!enabled||!a||a.hp<=0||a.entryActive){this.clear();return;}
  const spec=systemAbility(data.unit,a),ctx=this.ctx;
  ctx.clearRect(0,0,1920,1080);
  const active=!!a.systemId&&time<a.systemUntil,charging=(a.systemCharge||0)>0;
  this.panel.hidden=!active&&!charging;
  this.panel.classList.toggle('active',active);
  this.label.textContent=active?`${spec?.name||a.systemId} ${Math.ceil(Math.max(0,a.systemUntil-time))}s`:`${spec?.name||'SYSTEM'} START`;
  this.fill.style.width=`${100*(active?Math.max(0,(a.systemUntil-time)/SYSTEM_DURATION):(a.systemCharge||0))}%`;
  const red=active&&spec?.type==='overdrive';this.canvas.hidden=!red;
  if(!red)return;
  const age=Math.max(0,time-a.systemStartedAt),alpha=.12+.12*(.5+.5*Math.sin(age*Math.PI*2/1.8));
  ctx.save();ctx.globalAlpha=alpha;
  const g=ctx.createRadialGradient(960,540,380,960,540,1050);g.addColorStop(0,'rgba(200,0,0,0)');g.addColorStop(.65,'rgba(225,12,18,.12)');g.addColorStop(1,'rgba(255,24,34,1)');ctx.fillStyle=g;ctx.fillRect(0,0,1920,1080);ctx.restore();
  const effect=data.effects[spec.effect],image=effect&&images['effects/'+effect.texture];
  if(image&&age<effect.duration){const frame=Math.min(effect.endFrame,Math.floor(age*effect.fps)),fw=image.width/effect.frames,ratio=Math.min(900/fw,560/image.height);ctx.save();ctx.globalAlpha=Math.min(1,age/.12,(effect.duration-age)/.2);ctx.drawImage(image,frame*fw,0,fw,image.height,960-fw*ratio/2,540-image.height*ratio/2,fw*ratio,image.height*ratio);ctx.restore();}
 }
}
