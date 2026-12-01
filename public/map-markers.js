import {mapBases} from './deployment-points.js';
export function mapMarkers(map, points=[]) {
  return [...mapBases(map).map(p=>({...p,base:true})),...points.map((p,i)=>({...p,base:false,number:i+1}))];
}
export function drawMapMarker(ctx,x,y,r,base,number,color,selected=false){
  ctx.save();ctx.translate(x,y);ctx.lineWidth=Math.max(2,r*.16);ctx.strokeStyle=color;ctx.fillStyle=base?color:"#102330ee";ctx.beginPath();
  if(base){ctx.moveTo(-r,r);ctx.lineTo(r,r);ctx.lineTo(r,-r*.25);ctx.lineTo(r*.45,-r*.25);ctx.lineTo(r*.45,-r);ctx.lineTo(-r*.45,-r);ctx.lineTo(-r*.45,-r*.25);ctx.lineTo(-r,-r*.25);ctx.closePath();}
  else ctx.arc(0,0,r,0,Math.PI*2);
  ctx.fill();ctx.stroke();if(selected){ctx.beginPath();for(const [sx,sy]of [[-1,-1],[1,-1],[-1,1],[1,1]]){ctx.moveTo(sx*(r+9),sy*(r-1));ctx.lineTo(sx*(r+9),sy*(r+9));ctx.lineTo(sx*(r-1),sy*(r+9));}ctx.strokeStyle="#65ff9b";ctx.lineWidth=3;ctx.stroke();}
  ctx.fillStyle="#fff";ctx.font=`bold ${Math.round(r*1.25)}px sans-serif`;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(String(number),0,base?r*.18:0);ctx.restore();
}

export function baseZoneRadius(map,base){return (base.radius??map.baseRadius??map.points?.[0]?.radius??200)*2.5;}
export function drawBaseZone(ctx,x,y,r,color){ctx.save();ctx.globalAlpha=.35;ctx.strokeStyle=color;ctx.lineWidth=2;ctx.setLineDash([10,8]);ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.stroke();ctx.restore();}

export function captureMarkerColor(p,team,time){
 const color=owner=>owner==null?'#aaa':owner===team?'#60c8ff':'#ff626e';
 return !p.base&&p.capturing!=null&&p.progress>0&&Math.floor(time*3)%2?color(p.capturing):color(p.owner);
}
