import {exhaustMounts,permanentExhaust} from './propulsion-mounts.js';
import {presentationPose} from './presentation-pose.js';
import {elevationScale} from './elevation-presentation.js';
import {transform} from './skeleton.js';import {unitData} from './catalog.js';
export class BoostTrails{
 constructor(){this.clear();}clear(){this.points=[];this.last=new Map();this.mounts=new Map();this.time=0;}
 update(data,actors,time,enabled,visible){
  if(time<this.time||time-this.time>2)this.clear();this.time=time;
  this.points=enabled?this.points.filter(p=>time-p.t<p.life):[];const active=new Set();
  for(const a of actors){const unit=unitData(data,a).unit;if(unit.vehicleController?.type==='tank')continue;if(!enabled||a.hp<=0||a.opticalCloaked||!(permanentExhaust(unit)||((a.inSpace||data.battleMap?.environment==='space')?a.moving:(a.boosting||a.flying)))||!visible(a))continue;
   const model=unitData(data,a),type=model.unit.abilities?.find(s=>s.id===a.systemId)?.type;
   if(!permanentExhaust(unit)&&!a.inSpace&&a.overheated&&!a.attack?.skill&&type!=='overboost')continue;active.add(a.id);if(time-(this.last.get(a.id)??-Infinity)<.045)continue;this.last.set(a.id,time);
   const mount=transform(model.unit,{bone:'Body'},a.angle,presentationPose(data,a,a.renderTime??time)),angle=mount.rotation-Math.PI/2,c=Math.cos(angle),s=Math.sin(angle);
   const scale=2.6*elevationScale(a);
   for(const [side,nozzle] of exhaustMounts(unit).entries()){
    const key=a.id+':'+side,x=a.x+(mount.x+nozzle.y*c-nozzle.x*s)*scale,y=a.y-(a.elevation||0)+(mount.y+nozzle.y*s+nozzle.x*c)*scale,previous=this.mounts.get(key);
    const connected=previous&&time-previous.t<.12&&Math.hypot(x-previous.x,y-previous.y)<150;
    this.points.push({x,y,endX:connected?previous.x:x-c*(a.boosting?10:5),endY:connected?previous.y:y-s*(a.boosting?10:5),vx:-c*24,vy:-s*24,t:time,width:(nozzle.size||1)*4.5,life:a.inSpace&&!a.boosting?.5:.8,submerged:a.submerged,inSpace:a.inSpace,red:['overdrive','overboost'].includes(type)});
    this.mounts.set(key,{x,y,t:time,id:a.id});
   }
  }
  for(const id of this.last.keys())if(!active.has(id))this.last.delete(id);for(const [key,p] of this.mounts)if(!active.has(p.id))this.mounts.delete(key);if(this.points.length>500)this.points.splice(0,this.points.length-500);
 }
 draw(ctx,time){ctx.save();ctx.lineCap='round';ctx.lineWidth=2.2;for(const p of this.points){const age=time-p.t,t=age/p.life;ctx.globalAlpha=(1-t)*.35*(p.submerged?.64:1)*(p.inSpace?.65:1);ctx.lineWidth=p.width*(1-t*.65);ctx.strokeStyle=p.red?'#ff6371':'#9bdbff';ctx.beginPath();ctx.moveTo(p.x+p.vx*age,p.y+p.vy*age);ctx.lineTo(p.endX+p.vx*age,p.endY+p.vy*age);ctx.stroke();if(p.inSpace){ctx.fillStyle=ctx.strokeStyle;const spread=age*13;for(const side of [-1,1]){const phase=p.t*47+side*2,px=p.x+p.vx*age+Math.cos(phase)*spread,py=p.y+p.vy*age+Math.sin(phase)*spread;ctx.fillRect(px,py,1.5*(1-t)+.5,1.5*(1-t)+.5);}}}ctx.restore();}
}
