import {actorLocalPose,transform} from './skeleton.js';import {unitData} from './catalog.js';
export class BoostTrails{
 constructor(){this.clear();}clear(){this.points=[];this.last=new Map();this.time=0;}
 update(data,actors,time,enabled,visible){
  if(time<this.time||time-this.time>2)this.clear();this.time=time;
  this.points=enabled?this.points.filter(p=>time-p.t<.65):[];const active=new Set();
  for(const a of actors){if(!enabled||a.hp<=0||!(a.boosting||a.flying)||!visible(a))continue;
   const model=unitData(data,a),type=model.unit.abilities?.find(s=>s.id===a.systemId)?.type;
   if(a.overheated&&!a.attack?.skill&&type!=='overboost')continue;active.add(a.id);if(time-(this.last.get(a.id)??-Infinity)<.045)continue;this.last.set(a.id,time);
   const mount=transform(model.unit,{bone:'Body'},a.angle,actorLocalPose(model,a,a.renderTime??time)),angle=mount.rotation-Math.PI/2,c=Math.cos(angle),s=Math.sin(angle);
   for(const side of [-5,5])this.points.push({x:a.x+(mount.x-8*c-side*s)*2.6,y:a.y-(a.elevation||0)+(mount.y-8*s+side*c)*2.6,vx:-c*24,vy:-s*24,t:time,submerged:a.submerged,red:['overdrive','overboost'].includes(type)});
  }
  for(const id of this.last.keys())if(!active.has(id))this.last.delete(id);if(this.points.length>500)this.points.splice(0,this.points.length-500);
 }
 draw(ctx,time){ctx.save();ctx.lineCap='round';ctx.lineWidth=2.2;for(const p of this.points){const age=time-p.t,t=age/.65;ctx.globalAlpha=(1-t)*.35*(p.submerged?.64:1);ctx.strokeStyle=p.red?'#ff6371':'#9bdbff';ctx.beginPath();ctx.moveTo(p.x+p.vx*age,p.y+p.vy*age);ctx.lineTo(p.x+p.vx*(age+.045),p.y+p.vy*(age+.045));ctx.stroke();}ctx.restore();}
}
