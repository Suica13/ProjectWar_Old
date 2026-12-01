// Authored independently from Guard and weapon swing clips. Coordinates use the unit rig.
export const CLASH_ANIMATION='Melee_Clash';
const pose={Body:{x:0,y:-.5,dir:-30},Head:{x:0,y:-.5,dir:0},Eye:{x:0,y:-.5,dir:0},Pelvis:{x:0,y:0,dir:0},RightArm:{x:-2,y:6.5,dir:-20},RightShoulder:{x:-1.5,y:4.5,dir:-10},RightWeapon:{x:0,y:0,dir:-20},LeftArm:{x:1.2,y:-5,dir:-30},LeftShoulder:{x:1.2,y:-5,dir:-30},LeftWeapon:{x:1.2,y:-5,dir:-30},LeftLeg:{x:-1,y:-3,dir:-12},LeftFoot:{x:-1,y:-3,dir:-12},RightLeg:{x:0,y:3,dir:-4},RightFoot:{x:0,y:3,dir:-4}};
export const defaultClashAnimation={duration:1,loop:true,space:'legacy',curves:Object.fromEntries(Object.entries(pose).map(([bone,fields])=>[bone,Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,[[0,value],[1,value]]]))]))};
export function validateAnimation(clip){
 if(!clip||!Number.isFinite(clip.duration)||clip.duration<.05||clip.duration>60||!['legacy','local'].includes(clip.space)||!clip.curves||typeof clip.curves!=='object')throw Error('无效动画格式或时长');
 for(const [bone,fields]of Object.entries(clip.curves)){if(!/^[\w$]+$/.test(bone))throw Error('无效骨骼');for(const [key,points]of Object.entries(fields)){if(!['x','y','dir','height'].includes(key)||!Array.isArray(points)||!points.length||points.length>2000)throw Error('无效轨道');let previous=-1;for(const p of points){if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||p[0]<0||p[0]>clip.duration||p[0]<=previous)throw Error('关键帧必须按时间排列且不能重复');previous=p[0];}}}return clip;
}
export function setAnimationKey(clip,bone,field,time,value){clip.curves=structuredClone(clip.curves);clip.curves[bone]??={};const points=clip.curves[bone][field]??=[];const i=points.findIndex(p=>Math.abs(p[0]-time)<.0001);if(i>=0)points[i]=[time,value];else points.push([time,value]);points.sort((a,b)=>a[0]-b[0]);}

export function moveBoneKeys(clip,bone,from,to){
 to=Math.round(Math.max(0,Math.min(clip.duration,to))*1000)/1000;
 clip.curves=structuredClone(clip.curves);
 for(const [field,points]of Object.entries(clip.curves[bone]||{})){
  const key=points.find(p=>Math.abs(p[0]-from)<.0001);if(!key)continue;
  clip.curves[bone][field]=points.filter(p=>Math.abs(p[0]-from)>=.0001&&Math.abs(p[0]-to)>=.0001).concat([[to,key[1]]]).sort((a,b)=>a[0]-b[0]);
 }
 return to;
}
