import {mapBases} from './deployment-points.js';
export function mapMarkers(map, points=[]) {
  return [...mapBases(map).map(p=>({...p,base:true})),...points.map((p,i)=>({...p,base:false,number:i+1}))];
}
export function drawMapMarker(ctx,x,y,r,base,number,color,selected=false){
  ctx.save();ctx.translate(x,y);ctx.lineWidth=Math.max(2,r*.16);ctx.strokeStyle=color;ctx.fillStyle=base?color:"#102330ee";ctx.beginPath();
  if(base){ctx.moveTo(-r,r);ctx.lineTo(r,r);ctx.lineTo(r,-r*.25);ctx.lineTo(r*.45,-r*.25);ctx.lineTo(r*.45,-r);ctx.lineTo(-r*.45,-r);ctx.lineTo(-r*.45,-r*.25);ctx.lineTo(-r,-r*.25);ctx.closePath();}
  else ctx.arc(0,0,r,0,Math.PI*2);
  ctx.fill();ctx.stroke();if(selected){ctx.beginPath();ctx.arc(0,0,r+5,0,Math.PI*2);ctx.strokeStyle="#fff";ctx.lineWidth=2;ctx.stroke();}
  ctx.fillStyle="#fff";ctx.font=`bold ${Math.round(r*1.25)}px sans-serif`;ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(String(number),0,base?r*.18:0);ctx.restore();
}
