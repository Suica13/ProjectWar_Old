import {ObjectPool,expireParticles,trimParticles} from './object-pool.js';
import {graphicsProfile} from './graphics-quality.js';
import {exhaustMounts,permanentExhaust} from './propulsion-mounts.js';
import {presentationPose} from './presentation-pose.js';
import {elevationScale} from './elevation-presentation.js';
import {transform} from './skeleton.js';import {unitData} from './catalog.js';
export class BoostTrails{
 constructor(){this.pool=new ObjectPool(600);this.points=[];this.clear();}clear(){for(const p of this.points)this.pool.release(p);this.points.length=0;this.last=new Map();this.mounts=new Map();this.time=0;}
 update(data,actors,time,enabled,visible){
  if(time<this.time||time-this.time>2)this.clear();this.time=time;
  expireParticles(this.points,time,enabled,this.pool);const active=new Set();
  for(const a of actors){if(!enabled||!visible(a))continue;const unit=unitData(data,a).unit;if(unit.vehicleController?.type==='tank')continue;if(a.hp<=0||a.opticalCloaked||!(permanentExhaust(unit)||((a.inSpace||data.battleMap?.environment==='space')?a.moving:(a.boosting||a.flying))))continue;
   const model=unitData(data,a),type=model.unit.abilities?.find(s=>s.id===a.systemId)?.type;
   if(!permanentExhaust(unit)&&!a.inSpace&&a.overheated&&!a.attack?.skill&&type!=='overboost')continue;active.add(a.id);if(time-(this.last.get(a.id)??-Infinity)<graphicsProfile().trailInterval)continue;this.last.set(a.id,time);
   const mount=transform(model.unit,{bone:'Body'},a.angle,presentationPose(data,a,a.renderTime??time)),angle=mount.rotation-Math.PI/2,c=Math.cos(angle),s=Math.sin(angle);
   const scale=2.6*elevationScale(a);
   for(const [side,nozzle] of exhaustMounts(unit).entries()){
    const key=a.id+':'+side,x=a.x+(mount.x+nozzle.y*c-nozzle.x*s)*scale,y=a.y-(a.elevation||0)+(mount.y+nozzle.y*s+nozzle.x*c)*scale,previous=this.mounts.get(key);
    const connected=previous&&time-previous.t<.12&&Math.hypot(x-previous.x,y-previous.y)<150;
    this.points.push(Object.assign(this.pool.acquire(),{key,connected:!!connected,x,y,endX:connected?previous.x:x-c*(a.boosting?10:5),endY:connected?previous.y:y-s*(a.boosting?10:5),vx:-c*24,vy:-s*24,t:time,width:(nozzle.size||1)*4.5*1.25*1.5*1.25,life:(a.inSpace&&!a.boosting?.5:.8)*1.25,submerged:a.submerged,inSpace:a.inSpace,red:['overdrive','overboost'].includes(type)}));
    this.mounts.set(key,{x,y,t:time,id:a.id});
   }
  }
  for(const id of this.last.keys())if(!active.has(id))this.last.delete(id);for(const [key,p] of this.mounts)if(!active.has(p.id))this.mounts.delete(key);trimParticles(this.points,500,this.pool);
 }
 draw(ctx,time){
  if(!this.points.length)return;
  ctx.save();const ribbons=new Map(),runs=[];
  for(const p of this.points){let run=ribbons.get(p.key);if(!run||!p.connected||run.at(-1)?.red!==p.red||run.at(-1)?.submerged!==p.submerged){run=[];ribbons.set(p.key,run);runs.push(run);}run.push(p);}
  const edge=points=>{for(let i=1;i<points.length-1;i++)ctx.quadraticCurveTo(points[i].x,points[i].y,(points[i].x+points[i+1].x)/2,(points[i].y+points[i+1].y)/2);const p=points.at(-1);ctx.lineTo(p.x,p.y);};
  for(const run of runs){
   const nodes=run.map(p=>{const age=Math.max(0,time-p.t),fade=Math.max(0,1-age/p.life);return {x:p.x+p.vx*age,y:p.y+p.vy*age,width:p.width*fade*.5,p,fade};});
   if(nodes.length<2)continue;const first=nodes[0],last=nodes.at(-1),color=last.p.red?'#ff6371':'#9bdbff';
   const gradient=ctx.createLinearGradient(first.x,first.y,last.x,last.y);gradient.addColorStop(0,'transparent');gradient.addColorStop(1,color);
   ctx.fillStyle=gradient;ctx.globalAlpha=.35*last.fade*(last.p.submerged?.64:1)*(last.p.inSpace?.65:1);
   const left=[],right=[];
   for(let i=0;i<nodes.length;i++){
    const p=nodes[i],before=nodes[Math.max(0,i-1)],after=nodes[Math.min(nodes.length-1,i+1)],dx=after.x-before.x,dy=after.y-before.y,length=Math.hypot(dx,dy)||1;
    const width=p.width*Math.min(1,(i+1)/3),nx=-dy/length*width,ny=dx/length*width;
    left.push({x:p.x+nx,y:p.y+ny});right.push({x:p.x-nx,y:p.y-ny});
   }
   if(ctx.fillRibbon){ctx.fillRibbon(left,right);continue;}
   ctx.beginPath();ctx.moveTo(first.x,first.y);edge(left);ctx.quadraticCurveTo(last.x,last.y,right.at(-1).x,right.at(-1).y);edge(right.reverse());ctx.closePath();ctx.fill();
  }
  // Keep sparse drifting particles in space; the continuous ribbon carries the motion.
  for(const p of this.points){if(!p.inSpace)continue;const age=time-p.t,t=age/p.life;ctx.globalAlpha=Math.max(0,1-t)*.22*(p.submerged?.64:1);ctx.fillStyle=p.red?'#ff6371':'#9bdbff';for(const side of [-1,1]){const phase=p.t*47+side*2,spread=age*13;ctx.fillRect(p.x+p.vx*age+Math.cos(phase)*spread,p.y+p.vy*age+Math.sin(phase)*spread,1.5*(1-t)+.5,1.5*(1-t)+.5);}}
  ctx.restore();
 }
}
