// Installed in the test page only. GPU call durations are synchronous CPU wall time.
export function installLongDrawProfiler() {
 let measuring=false,frameStart=0,lastMark=0,part='setup';
 const stageMs={},calls=[],worst=[];
 // Include Canvas readback because it may synchronously wait on another surface.
 const groups=[
  [window.WebGLRenderingContext?.prototype,['texImage2D','texSubImage2D','bufferData','bufferSubData','drawArrays','drawElements','copyTexSubImage2D','readPixels','getParameter','getError']],
  [window.CanvasRenderingContext2D?.prototype,['getImageData','drawImage']]
 ];
 for(const [prototype,methods] of groups){
  if(!prototype)continue;
  for(const name of methods){
   const original=prototype[name];
   if(!original)continue;
   prototype[name]=function(...args){
    if(!measuring||!frameStart)return original.apply(this,args);
    const start=performance.now();
    try{return original.apply(this,args);}
    finally{
     const duration=performance.now()-start;
     if(duration>=8){
      const call={name,duration,offset:start-frameStart};
      if(name==='getImageData')call.size=[args[2],args[3]];
      if(duration>=40)call.caller=new Error().stack?.split('\n').slice(2,7);
      calls.push(call);
     }
    }
   };
  }
 }
 window.slowDrawProbe={
  begin(){measuring=true;worst.length=0;},
  startFrame(now){
   if(!measuring)return;
   frameStart=lastMark=now;part='setup';calls.length=0;
   for(const key in stageMs)stageMs[key]=0;
  },
  mark(name,now){
   if(!measuring||!frameStart)return;
   stageMs[name]=(stageMs[name]||0)+now-lastMark;lastMark=now;part=name;
  },
  markShadowStamp(start,actor){
   if(!frameStart)return;
   const duration=performance.now()-start;
   if(duration>=8)calls.push({name:'shadowStamp',duration,offset:start-frameStart,unit:actor.unitId,slot:actor.slot});
  },
  end(now){
   if(!measuring||!frameStart)return;
   const duration=now-frameStart;
   if(duration>=80&&(worst.length<12||duration>worst.at(-1).duration)){
    const stages={...stageMs,afterLastMark:now-lastMark};
    const graphics=window.ProjectWar.graphics;
    worst.push({at:frameStart,duration,stages,lastMark:part,uploads:graphics.uploads,
     draws:graphics.drawCalls,visible:graphics.onscreenActors,
     synchronousCalls:[...calls].sort((a,b)=>b.duration-a.duration).slice(0,8)});
    worst.sort((a,b)=>b.duration-a.duration);worst.length=Math.min(12,worst.length);
   }
   frameStart=0;
  },
  results(){return worst;}
 };
}

// DevTools profile timestamps and NavigationStart use the monotonic clock in
// microseconds and seconds respectively. Page stage markers use milliseconds.
export function summarizeSlowProfiles(profile,navigationStart,slowDraws){
 const nodes=new Map(profile.nodes.map(n=>[n.id,n.callFrame]));
 let at=profile.startTime;
 const times=(profile.timeDeltas||[]).map(delta=>(at+=delta));
 return slowDraws.slice(0,5).map(frame=>{
  const start=navigationStart*1e6+frame.at*1000,end=start+frame.duration*1000;
  const counts=new Map();
  let elapsed=0,samples=0;
  for(let i=0;i<times.length;i++){
   const next=times[i+1]??profile.endTime;
   const overlap=Math.min(next,end)-Math.max(times[i],start);
   if(overlap<=0)continue;
   const id=profile.samples[i];counts.set(id,(counts.get(id)||0)+overlap);
   elapsed+=overlap;samples++;
  }
  const functions=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([id,us])=>{
   const f=nodes.get(id);
   return {name:f?.functionName||'(anonymous)',source:f?.url.split('/').at(-1),line:(f?.lineNumber??-1)+1,
    attributedMs:us/1000};
  });
  return {frameStart:frame.at,duration:frame.duration,coveredMs:elapsed/1000,samples,functions};
 });
}
