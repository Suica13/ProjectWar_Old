import {elevationScale} from './elevation-presentation.js';
// Vehicle hull steering and independently articulated turrets, shared by simulation/rendering.
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function steerVehicle(unit,a,input,aim,step,dt,time){
 const c=unit.vehicleController;if(!c)return false;
 a.vehicleAim=aim;
 a.shipAimPoint=Number.isFinite(input.aimX)&&Number.isFinite(input.aimY)?{x:input.aimX,y:input.aimY}:null;
 a.turretTargets??={};
 if(input.vehicleKeyboard&&c.type==='aircraft')a.angle=wrap(a.angle+clamp(wrap(aim-a.angle),-step,step));
 else if(input.vehicleKeyboard&&c.type==='ship')a.angle=wrap(a.angle+input.x*step);
 else if(Math.hypot(input.x,input.y)>.01){const heading=Math.atan2(input.y,input.x);a.angle=wrap(a.angle+clamp(wrap(heading-a.angle),-step,step));}
 a.turretAngles??={};
 for(const turret of c.turrets){
  const idle=(turret.idleDir||0)*Math.PI/180,arc=(turret.arc??180)*Math.PI/180;
  const sweep=a.vehicleSweep?.bones.includes(turret.bone)&&time<=a.vehicleSweep.until?a.vehicleSweep:null;
  const bone=unit.skeleton[turret.bone]||{},size=2.6*elevationScale(a),x=a.x+(Math.cos(a.angle)*(bone.y||0)-Math.sin(a.angle)*(bone.x||0))*size,y=a.y+(Math.sin(a.angle)*(bone.y||0)+Math.cos(a.angle)*(bone.x||0))*size;
  const bearing=c.type==='ship'&&a.shipAimMode!=='direction'&&a.shipAimPoint?Math.atan2(a.shipAimPoint.y-y,a.shipAimPoint.x-x):aim;
  const target=(sweep?sweep.aim+Math.sin((time-sweep.start)/sweep.duration*Math.PI*2)*sweep.degrees*Math.PI/180:bearing)-a.angle;
  a.turretTargets[turret.bone]=target;
  const goal=idle+clamp(wrap(target-idle),-arc,arc),current=a.turretAngles[turret.bone]??idle;
  a.turretAngles[turret.bone]=current+clamp(wrap(goal-current),-Math.PI*dt,Math.PI*dt);
 }
 return true;
}
export function vehiclePose(unit,a){
 return Object.fromEntries((unit.vehicleController?.turrets||[]).map(t=>[t.bone,{dir:(a.turretAngles?.[t.bone]??(t.idleDir||0)*Math.PI/180)*180/Math.PI-(unit.skeleton[t.bone]?.endDirOffset||0)-(unit.skeleton[t.bone]?.drawDirOffset||0)}]));
}
export function vehicleFireAngle(unit,a,w,slot){
 if(!unit.vehicleController)return a.angle;
 const m=w.muzzle?.mounts?.[(a.shotBarrels?.[slot]??0)%w.muzzle.mounts.length]||w.muzzle;
 return a.angle+(a.turretAngles?.[m?.bone]??((unit.skeleton[m?.bone]?.endDirOffset||0)*Math.PI/180));
}
export function beginTurretSweep(a,w,time){
 if(!w.turretSweep)return;
 a.vehicleSweep={...w.turretSweep,start:time,until:time+w.turretSweep.duration,aim:a.vehicleAim??a.angle,bones:(w.muzzle?.mounts||[w.muzzle]).filter(Boolean).map(m=>m.bone)};
}
export function bombRelease(a,muzzle,gravity=50){
 const height=Math.max(0,(a.elevation||1)-3),duration=Math.sqrt(2*height/gravity),vx=a.vx||0,vy=a.vy||0;
 return {bomb:true,bombGravity:gravity,bombHeight:height,elevation:height,initialElevation:height,groundTarget:{x:muzzle.x+vx*duration,y:muzzle.y+vy*duration},flightRemaining:duration,life:duration+.1,speed:Math.hypot(vx,vy),angle:Math.atan2(vy,vx)};
}

export const noMovementCollision=(unit,a)=>!!a.flying||['aircraft','ship'].includes(unit.vehicleController?.type);

export function turretStatus(unit,a,bone){
 const t=unit.vehicleController?.turrets.find(t=>t.bone===bone);if(!t)return 'outside';
 const target=a.turretTargets?.[bone];if(!Number.isFinite(target))return 'turning';
 const idle=(t.idleDir||0)*Math.PI/180,arc=(t.arc??180)*Math.PI/180;
 if(Math.abs(wrap(target-idle))>arc+1e-6)return 'outside';
 return Math.abs(wrap(target-(a.turretAngles?.[bone]??idle)))<=3*Math.PI/180?'ready':'turning';
}
export function shipCanFire(unit,a,w,slot){
 if(unit.vehicleController?.type!=='ship')return true;
 const mounts=w.muzzle?.mounts||[w.muzzle],m=mounts[(a.shotBarrels?.[slot]||0)%mounts.length];
 return turretStatus(unit,a,m?.bone)==='ready';
}
