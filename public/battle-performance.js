// Optional four-Hz diagnostic for packaged/mobile clients without a JS console.
export class BattlePerformance {
 constructor(host){this.node=document.createElement('pre');this.node.id='battlePerformance';this.node.translate=false;this.node.hidden=true;this.node.style.cssText='position:absolute;right:18px;top:62px;z-index:30;pointer-events:none;margin:0;padding:9px 12px;background:#071720d9;border:1px solid #467284;color:#cae8ed;font:15px/1.4 monospace;white-space:pre';if(globalThis.matchMedia?.('(pointer:coarse)').matches)this.node.style.fontSize='32px';host.append(this.node);this.reset();}
 reset(){this.node.hidden=true;this.at=0;this.frames=0;this.renderMs=0;this.lastMetrics=null;}
 sample(renderMs,now,enabled,graphics,metrics,lag){
  this.node.hidden=!enabled;if(!enabled){this.at=0;this.frames=this.renderMs=0;this.lastMetrics=null;return;}
  if(!this.at){this.at=now;this.lastMetrics=metrics?{...metrics}:null;return;}
  this.frames++;this.renderMs+=renderMs;const elapsed=now-this.at;if(elapsed<250)return;
  const before=this.lastMetrics,ticks=metrics&&before?metrics.ticks-before.ticks:0,step=ticks?(metrics.stepMs-before.stepMs)/ticks:0,publishes=metrics&&before?metrics.publishes-before.publishes:0,copy=publishes?(metrics.publishMs-before.publishMs)/publishes:0;
  const simElapsed=metrics&&before&&metrics.sampleTime>before.sampleTime?metrics.sampleTime-before.sampleTime:elapsed;
  this.node.textContent=[`${(this.frames*1000/elapsed).toFixed(1)} FPS | ${graphics?'WebGL':'Canvas2D'}`,`Render ${(this.renderMs/this.frames).toFixed(2)} ms`,metrics?`Sim ${step.toFixed(2)} ms | ${(ticks*1000/simElapsed).toFixed(0)} Hz | Worker`:'Sim: main / network',metrics?`Sync ${copy.toFixed(2)} ms | age ${Math.max(0,lag||0).toFixed(0)} ms`:'',`Visible ${graphics?.visibleActors??'-'} | shots ${graphics?.visibleProjectiles??'-'}`,`Draw ${graphics?.drawCalls??'-'} | GPU tex ${((graphics?.textureBytes||0)/1048576).toFixed(1)} MB`].filter(Boolean).join('\n');this.frames=this.renderMs=0;this.at=now;this.lastMetrics=metrics?{...metrics}:null;
 }
}
