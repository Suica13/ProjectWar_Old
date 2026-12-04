// Optional four-Hz diagnostic for packaged/mobile clients without a JS console.
export class BattlePerformance {
 constructor(host){this.node=document.createElement('pre');this.node.id='battlePerformance';this.node.translate=false;this.node.hidden=true;this.node.style.cssText='position:absolute;right:18px;top:62px;z-index:30;pointer-events:none;margin:0;padding:9px 12px;background:#071720d9;border:1px solid #467284;color:#cae8ed;font:15px/1.4 monospace;white-space:pre';if(globalThis.matchMedia?.('(pointer:coarse)').matches)this.node.style.fontSize='32px';host.append(this.node);this.reset();}
 reset(){this.node.hidden=true;this.at=0;this.frames=0;this.renderMs=0;this.lastMetrics=null;this.lastPaint=0;this.intervals=new Float32Array(120);this.index=0;this.intervalCount=0;}
 sample(renderMs,now,enabled,graphics,metrics,lag){
  if(!enabled){if(!this.node.hidden)this.reset();return;}
  this.node.hidden=false;
  if(this.lastPaint){
   this.intervals[this.index++]=now-this.lastPaint;
   this.index%=this.intervals.length;
   this.intervalCount=Math.min(this.intervalCount+1,this.intervals.length);
  }
  this.lastPaint=now;
  if(!this.at){this.at=now;this.lastMetrics=metrics?{...metrics}:null;return;}
  this.frames++;this.renderMs+=renderMs;const elapsed=now-this.at;if(elapsed<250)return;
  const before=this.lastMetrics,ticks=metrics&&before?metrics.ticks-before.ticks:0,step=ticks?(metrics.stepMs-before.stepMs)/ticks:0,publishes=metrics&&before?metrics.publishes-before.publishes:0,copy=publishes?(metrics.publishMs-before.publishMs)/publishes:0;
  const simElapsed=metrics&&before&&metrics.sampleTime>before.sampleTime?metrics.sampleTime-before.sampleTime:elapsed;
  const sorted=this.intervals.slice(0,this.intervalCount).sort();
  const p95=sorted[Math.ceil(sorted.length*.95)-1];
  this.node.textContent=[`${(this.frames*1000/elapsed).toFixed(1)} FPS | P95 ${p95.toFixed(1)} ms | ${graphics?'WebGL':'Canvas2D'}`,`Render ${(this.renderMs/this.frames).toFixed(2)} ms`,graphics?`GPU ${Number.isFinite(graphics.gpuMs)?graphics.gpuMs.toFixed(2)+' ms':'—'}`:'',metrics?`Sim ${step.toFixed(2)} ms | ${(ticks*1000/simElapsed).toFixed(0)} Hz | ${metrics.thread==="main"?"Main":"Worker"}`:'Sim: network',metrics&&metrics.thread!=='main'?`Sync ${copy.toFixed(2)} ms | age ${Math.max(0,lag||0).toFixed(0)} ms`:'',`Visible ${graphics?.onscreenActors??'-'} | shots ${graphics?.visibleProjectiles??'-'}`,`Draw ${graphics?.drawCalls??'-'} | GPU tex ${((graphics?.textureBytes||0)/1048576).toFixed(1)} MB`].filter(Boolean).join('\n');this.frames=this.renderMs=0;this.at=now;this.lastMetrics=metrics?{...metrics}:null;
 }
}
