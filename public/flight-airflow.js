// One cached translucent stamp, bounded to 14 draws for the viewing pilot.
const clamp=n=>Math.max(0,Math.min(1,n));
export function airflowStrength(a,environment){
 if(!a||a.hp<=0||a.entryActive||environment==='space')return 0;
 return clamp(((a.elevation??1)-10)/20)*clamp((Math.hypot(a.vx||0,a.vy||0)-35)/240);
}
let stamp;
function cloudStamp(){
 if(stamp)return stamp;
 stamp=document.createElement('canvas');stamp.width=192;stamp.height=64;
 const ctx=stamp.getContext('2d');
 for(let i=0;i<7;i++){
  const x=30+i*22,y=32+Math.sin(i*1.7)*7,g=ctx.createRadialGradient(x,y,0,x,y,30);
  g.addColorStop(0,'rgba(213,239,245,.25)');g.addColorStop(.45,'rgba(205,231,242,.12)');g.addColorStop(1,'rgba(205,231,242,0)');
  ctx.fillStyle=g;ctx.fillRect(x-30,y-30,60,60);
 }
 return stamp;
}
export class FlightAirflow{
 constructor(){this.alpha=0;this.phase=0;this.lastTime=null;this.observer=null;this.angle=0;}
 draw(ctx,a,time,environment,width=1280,height=720){
  if(this.observer!==a?.id||time<(this.lastTime??time)){this.alpha=0;this.phase=0;this.lastTime=time;this.observer=a?.id;}
  const dt=Math.max(0,Math.min(.1,time-(this.lastTime??time)));this.lastTime=time;
  if(!a||a.hp<=0||a.entryActive||environment==='space'||(a.elevation??1)<=10){this.alpha=0;return;}
  const strength=airflowStrength(a,environment),speed=Math.hypot(a.vx||0,a.vy||0);
  this.alpha+=(strength-this.alpha)*(1-Math.exp(-dt/.25));
  if(speed>35)this.angle=Math.atan2(a.vy||0,a.vx||0);
  this.phase+=(60+speed*.9)*dt;
  if(this.alpha<.005)return;
  ctx.save();ctx.translate(width/2,height/2);ctx.rotate(this.angle);
  const image=cloudStamp(),extent=Math.hypot(width,height)*.6;
  for(let i=0;i<14;i++){
   const x=extent-((this.phase+i*173)%(extent*2)),side=i%2?1:-1,y=side*(height*.22+(i*47)%(height*.3))+Math.sin(time*1.2+i)*9;
   ctx.globalAlpha=this.alpha*Math.sin(Math.PI*(x+extent)/(extent*2))**2*.65;
   ctx.drawImage(image,x-90,y-12,180+(i%3)*35,24+(i%4)*5);
  }
  ctx.restore();
 }
}

let bank;
function cloudBank(){
 if(bank)return bank;
 bank=document.createElement('canvas');bank.width=320;bank.height=192;
 const b=bank.getContext('2d');
 for(let i=0;i<22;i++){
  const x=60+(i*73)%200,y=55+(i*37)%80,r=32+(i*13)%29;
  const g=b.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'rgba(225,239,245,.17)');g.addColorStop(.4,'rgba(215,232,242,.11)');g.addColorStop(1,'rgba(215,232,242,0)');
  b.fillStyle=g;b.fillRect(x-r,y-r,r*2,r*2);
 }
 return bank;
}
export const CLOUD_HEIGHT=30;
export const aboveClouds=a=>(a?.elevation??1)>=CLOUD_HEIGHT;
export function cloudSilhouette(map,actor,viewer){
 return map?.environment!=='space'&&actor.id!==viewer?.id&&aboveClouds(actor)&&!aboveClouds(viewer);
}
// World anchored cloud sheet: no per-unit particles or per-frame texture uploads.
export function drawFlightClouds(ctx,viewer,time,environment,bounds){
 if(environment==='space'||!aboveClouds(viewer))return;
 const image=cloudBank(),step=Math.max(520,Math.max(bounds.width,bounds.height)/8),drift=time*9;
 const left=Math.floor((bounds.x-drift)/step)-1,top=Math.floor(bounds.y/step)-1;
 ctx.save();ctx.imageSmoothingEnabled=true;
 for(let row=top;row<=Math.ceil((bounds.y+bounds.height)/step)+1;row++){
  for(let col=left;col<=Math.ceil((bounds.x+bounds.width-drift)/step)+1;col++){
   const seed=Math.sin(col*127.1+row*311.7)*43758.5453,noise=seed-Math.floor(seed);
   if(noise<.25)continue;
   ctx.globalAlpha=.55+noise*.2;
   ctx.drawImage(image,col*step+drift+noise*step*.5,row*step+noise*step*.8,step*(1.3+noise),step*(.8+noise*.35));
  }
 }
 ctx.restore();
}
