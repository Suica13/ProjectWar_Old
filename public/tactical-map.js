import {installMapRadar,refreshMapRadar} from './map-radar.js';
﻿import {mapMarkers,drawMapMarker,captureMarkerColor} from './map-markers.js';
export class TacticalMap {
 constructor(parent,data,terrain,choose){Object.assign(this,{data,terrain,choose});this.panel=document.createElement('div');this.panel.id='tacticalMap';this.panel.hidden=true;this.panel.innerHTML='<header><strong>TACTICAL MAP</strong><span></span><button type="button">M / ESC</button></header><div class="tactical-layers"><canvas width="1200" height="760"></canvas><canvas class="tactical-cursor" width="1200" height="760"></canvas></div>';parent.append(this.panel);const layers=this.panel.querySelector('.tactical-layers');layers.style.position='relative';installMapRadar(layers);this.canvas=this.panel.querySelector('canvas');this.cursorCanvas=this.panel.querySelector('.tactical-cursor');this.panel.querySelector('button').onclick=()=>this.close();this.canvas.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();};this.canvas.onpointermove=e=>{const r=this.canvas.getBoundingClientRect();this.cursor={x:((e.clientX-r.left)*1200/r.width-this.ox)/this.scale,y:((e.clientY-r.top)*760/r.height-this.oy)/this.scale};};this.canvas.onpointerleave=()=>{this.cursor=null;};this.canvas.onpointerdown=e=>{e.preventDefault();e.stopPropagation();if(e.button===2){this.close();return;}if(e.button!==0||!this.target||!this.me)return;const r=this.canvas.getBoundingClientRect(),x=((e.clientX-r.left)*1200/r.width-this.ox)/this.scale,y=((e.clientY-r.top)*760/r.height-this.oy)/this.scale;if(x<0||y<0||x>this.data.battleMap.width||y>this.data.battleMap.height||Math.hypot(x-this.me.x,y-this.me.y)>this.target.range)return;this.choose({slot:this.target.slot,x,y,nonce:Date.now()});this.close();};}
 get open(){return !this.panel.hidden;}
 show(target=null){this.markerUpdatedAt=-Infinity;this.target=target;this.cursor=null;this.panel.hidden=false;this.panel.querySelector('span').textContent=target?'\u5de6\u952e\u9009\u62e9\u70ae\u51fb\u5730\u70b9 / \u53f3\u952e\u53d6\u6d88':' ';}
 close(){this.panel.hidden=true;this.target=null;}
 update(state,me){if(!this.open)return;if(!me||me.hp<=0||state.match?.ended||state.match?.phase!=='active'){this.close();return;}this.me=me;const now=performance.now();if(now-(this.markerUpdatedAt??-Infinity)<1000)return;this.markerUpdatedAt=now;this.points=(state.points||[]).map(p=>({...p}));const ctx=this.canvas.getContext('2d'),map=this.data.battleMap,s=Math.min(1180/map.width,740/map.height);this.scale=s;const ox=this.ox=(1200-map.width*s)/2,oy=this.oy=(760-map.height*s)/2;ctx.clearRect(0,0,1200,760);if(this.cachedTerrain!==this.terrain||this.cachedMap!==map){this.terrainCache=document.createElement('canvas');this.terrainCache.width=1200;this.terrainCache.height=760;this.terrainCache.getContext('2d').drawImage(this.terrain,ox,oy,map.width*s,map.height*s);this.cachedTerrain=this.terrain;this.cachedMap=map;}ctx.drawImage(this.terrainCache,0,0);ctx.save();ctx.beginPath();ctx.rect(ox,oy,map.width*s,map.height*s);ctx.clip();
 if(this.target){ctx.fillStyle='#bba46a0d';ctx.strokeStyle='#bfb28a';ctx.lineWidth=2;ctx.beginPath();ctx.arc(ox+me.x*s,oy+me.y*s,this.target.range*s,0,Math.PI*2);ctx.fill();ctx.stroke();}
 
 for(const a of state.actors){if(a.hp<=0)continue;ctx.fillStyle=a.id===me.id?'#6dff95':a.team===me.team?'#60c8ff':'#ff626e';ctx.beginPath();ctx.arc(ox+a.x*s,oy+a.y*s,a.id===me.id?6:4,0,Math.PI*2);ctx.fill();}
 for(const p of mapMarkers(map,this.points||[]))drawMapMarker(ctx,ox+p.x*s,oy+p.y*s,14,p.base,p.number,captureMarkerColor(p,me.team,now/1000));
 ctx.restore();refreshMapRadar(this.canvas.parentElement);}
 present(){
 if(!this.open)return;
 const target=this.target,p=this.cursor,map=this.data.battleMap,s=this.scale,ox=this.ox,oy=this.oy,me=this.me;
 if(!target||!p||!me||!s){
  if(this.cursorPaint){this.cursorCanvas.getContext('2d').clearRect(0,0,1200,760);this.cursorPaint=null;}
  return;
 }
 const valid=p.x>=0&&p.y>=0&&p.x<=map.width&&p.y<=map.height&&Math.hypot(p.x-me.x,p.y-me.y)<=target.range;
 const previous=this.cursorPaint;
 if(previous&&previous.p===p&&previous.target===target&&previous.map===map&&previous.scale===s&&previous.valid===valid)return;
 this.cursorPaint={p,target,map,scale:s,valid};
 const ctx=this.cursorCanvas.getContext('2d');ctx.clearRect(0,0,1200,760);
 ctx.save();ctx.beginPath();ctx.rect(ox,oy,map.width*s,map.height*s);ctx.clip();
 {
 ctx.save();ctx.translate(ox+p.x*s,oy+p.y*s);ctx.strokeStyle=valid?'#c9c1a3':'#d97875';ctx.fillStyle=valid?'#c9b7800d':'#d9787510';ctx.lineWidth=2;
 const radius=(this.target.radius||150)*s;ctx.beginPath();ctx.arc(0,0,radius,0,Math.PI*2);ctx.fill();ctx.stroke();
 ctx.setLineDash([4,4]);ctx.beginPath();ctx.arc(0,0,((this.target.radius||150)+(this.target.blastRadius||91))*s,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
 for(let n=0;n<(this.target.count||3);n++){const a=n*2.399963,r=radius*Math.sqrt((n+.5)/(this.target.count||3));ctx.beginPath();ctx.arc(Math.cos(a)*r,Math.sin(a)*r,2,0,Math.PI*2);ctx.fillStyle=ctx.strokeStyle;ctx.fill();}
 ctx.beginPath();ctx.moveTo(-7,0);ctx.lineTo(7,0);ctx.moveTo(0,-7);ctx.lineTo(0,7);ctx.stroke();ctx.restore();}
 ctx.restore();}
}
