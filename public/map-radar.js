// A cached map copy supplies a subtle displaced scan strip; no per-frame map redraw.
export function installMapRadar(host){
 if(!document.getElementById('mapRadarStyle')){const s=document.createElement('style');s.id='mapRadarStyle';s.textContent=`
 .map-radar{position:absolute;inset:0;pointer-events:none;overflow:hidden;z-index:2}
 .map-radar canvas{position:absolute;inset:0;width:100%;height:100%;opacity:.65;animation:mapRadarScan 1s linear infinite,mapRadarRipple .24s ease-in-out infinite alternate;will-change:clip-path,transform}
 .map-radar:after{content:"";position:absolute;left:0;right:0;top:-10%;height:10%;background:linear-gradient(transparent,#70d9c00b 45%,#90ecd725 90%,#b5ffec50 98%,transparent);animation:mapRadarBand 1s linear infinite;will-change:transform}
 @keyframes mapRadarBand{from{transform:translateY(0)}to{transform:translateY(1100%)}}
 @keyframes mapRadarScan{from{clip-path:inset(-10% 0 100% 0)}to{clip-path:inset(100% 0 -10% 0)}}
 @keyframes mapRadarRipple{from{transform:translateX(-1.5px) skewX(-.12deg)}to{transform:translateX(1.5px) skewX(.12deg)}}
 `;document.head.append(s);}
 const radar=document.createElement('div');radar.className='map-radar';radar.setAttribute('aria-hidden','true');radar.append(document.createElement('canvas'));host.append(radar);
 host.querySelector('.deployment-map-scroll')?.addEventListener('scroll',()=>refreshMapRadar(host),{passive:true});
}
export function refreshMapRadar(host){
 const radar=host.querySelector('.map-radar'),copy=radar?.querySelector('canvas');if(!copy)return;
 const r=host.getBoundingClientRect();if(!r.width||!r.height)return;
 const w=Math.max(1,Math.round(r.width)),h=Math.max(1,Math.round(r.height));if(copy.width!==w||copy.height!==h){copy.width=w;copy.height=h;}
 const ctx=copy.getContext('2d');ctx.clearRect(0,0,w,h);
 for(const c of host.querySelectorAll('canvas')){if(radar.contains(c)||c.classList.contains('tactical-cursor'))continue;const b=c.getBoundingClientRect();if(b.width&&b.height)ctx.drawImage(c,b.left-r.left,b.top-r.top,b.width,b.height);}
}
export class DeploymentMapZoom{
 constructor(scroll,canvas,redraw){
  Object.assign(this,{scroll,canvas,redraw,zoom:1,max:3,points:new Map(),dragged:false});
  scroll.addEventListener('wheel',e=>{e.preventDefault();this.set(this.zoom*Math.exp(-e.deltaY*.002),e.clientX,e.clientY);},{passive:false});
  scroll.addEventListener('pointerdown',e=>{if(e.button!==0)return;this.points.set(e.pointerId,{x:e.clientX,y:e.clientY});scroll.setPointerCapture(e.pointerId);if(this.points.size===1)this.dragged=false;else this.dragged=true;});
  scroll.addEventListener('pointermove',e=>{
   const old=this.points.get(e.pointerId);if(!old)return;
   const before=[...this.points.values()];this.points.set(e.pointerId,{x:e.clientX,y:e.clientY});const after=[...this.points.values()];
   if(after.length===2){this.dragged=true;const distance=p=>Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y);this.set(this.zoom*distance(after)/Math.max(1,distance(before)),(after[0].x+after[1].x)/2,(after[0].y+after[1].y)/2);}
   else{const dx=e.clientX-old.x,dy=e.clientY-old.y;if(Math.hypot(dx,dy)>1)this.dragged=true;const r=scroll.getBoundingClientRect();scroll.scrollLeft-=dx*scroll.offsetWidth/r.width;scroll.scrollTop-=dy*scroll.offsetHeight/r.height;}
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture'])scroll.addEventListener(type,e=>this.points.delete(e.pointerId));
 }
 set(value,x,y){const next=Math.max(1,Math.min(this.max,value));if(next===this.zoom)return;const r=this.scroll.getBoundingClientRect(),px=(x-r.left)*this.scroll.offsetWidth/r.width,py=(y-r.top)*this.scroll.offsetHeight/r.height,u=(this.scroll.scrollLeft+px)/this.canvas.width,v=(this.scroll.scrollTop+py)/this.canvas.height;this.zoom=next;this.redraw();this.scroll.scrollLeft=u*this.canvas.width-px;this.scroll.scrollTop=v*this.canvas.height-py;}
}
