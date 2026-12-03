import {paddedView,inPresentationView,graphicsProfile} from './graphics-quality.js';
export function actorRenderRate(a,viewer,bounds,time,count){
 if(count<16||a.id===viewer?.id||a.id===viewer?.lock||a.entryActive||a.stun||a.hp<=0)return 0;
 const distance=viewer?Math.hypot(a.x-viewer.x,a.y-viewer.y):Infinity;
 if(distance<500||(distance<900&&(a.attack||a.chargeElapsed>0||time-Math.max(...Object.values(a.lastShot||{}))<.3)))return 0;
 const x=a.x+(a.entryOffsetX||0),y=a.y+(a.entryOffsetY||0)-(a.elevation||0);
 const edge=Math.max(Math.abs(x-(bounds.x+bounds.width/2))/(bounds.width/2),Math.abs(y-(bounds.y+bounds.height/2))/(bounds.height/2));
 if(graphicsProfile().shadowDistance===300&&distance>500)return edge>.65?12:20;
 return edge>.9?12:edge>.65?20:count>=32&&distance>=900?30:0;
}
const rates=new WeakMap();
export const renderRate=a=>rates.get(a)||0;
export function renderInterest(actors,viewer,bounds,time,enableLOD=true){const result=[],area=paddedView(bounds);for(const a of actors){const x=a.x+(a.entryOffsetX||0),y=a.y+(a.entryOffsetY||0)-(a.elevation||0);if(!inPresentationView(a,area))continue;rates.set(a,enableLOD?actorRenderRate(a,viewer,bounds,time,actors.length):0);result.push(a);}return result;}
