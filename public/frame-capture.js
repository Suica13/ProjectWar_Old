const performanceScenarios=[
 ['idle20','训练场 · 20 台静止'],
 ['battle50','25 对 25 · 交战'],
 ['battle100','50 对 50 · 余量测试']
];

// Explicit on-device capture. Nothing is transmitted and no timer runs between captures.
export class FrameCapture {
 constructor(duration=60000){this.duration=duration;this.frames=[];this.active=false;}
 start(context){
  this.context=context;this.active=true;this.frames.length=0;this.first=this.previous=null;this.simStart=this.simEnd=null;
  this.minActors=Infinity;this.maxActors=0;this.minVisible=Infinity;this.maxVisible=0;
  this.minZoom=Infinity;this.maxZoom=0;this.drawMs=0;this.gpuTotal=0;this.gpuCount=0;this.gpuAt=0;
 }
 sample(now,count,graphics,zoom,drawMs,width,height,simTime){
  if(!this.active)return null;
  if(Number.isFinite(simTime)){this.simStart??=simTime;this.simEnd=simTime;}
  const visible=graphics?.onscreenActors;
  this.finalWidth=width;this.finalHeight=height;
  if(Number.isFinite(graphics?.gpuMs)&&graphics.gpuSampleTime>(this.first??now)&&graphics.gpuSampleTime!==this.gpuAt){
   this.gpuAt=graphics.gpuSampleTime;this.gpuTotal+=graphics.gpuMs;this.gpuCount++;
  }
  this.minActors=Math.min(this.minActors,count);this.maxActors=Math.max(this.maxActors,count);
  if(Number.isFinite(visible)){this.minVisible=Math.min(this.minVisible,visible);this.maxVisible=Math.max(this.maxVisible,visible);}
  this.minZoom=Math.min(this.minZoom,zoom);this.maxZoom=Math.max(this.maxZoom,zoom);
  if(this.first===null){this.first=this.previous=now;return null;}
  this.drawMs+=drawMs||0;this.frames.push(now-this.previous);this.previous=now;
  return now-this.first>=this.duration?this.finish('completed'):null;
 }
 finish(status){
  if(!this.active)return null;
  this.active=false;
  const frames=this.frames.sort((a,b)=>a-b),elapsed=this.previous-this.first,n=frames.length;
  const percentile=p=>n?frames[Math.ceil(p*n)-1]:null;
  return {...this.context,status,elapsedMs:elapsed,frames:n,fps:elapsed?n*1000/elapsed:null,
   simulationSpeed:elapsed&&this.simStart!==null?(this.simEnd-this.simStart)*1000/elapsed:null,
   renderMeanMs:n?this.drawMs/n:null,gpuMeanMs:this.gpuCount?this.gpuTotal/this.gpuCount:null,gpuSamples:this.gpuCount,
   finalSurface:n?[this.finalWidth,this.finalHeight]:null,p95FrameMs:percentile(.95),p99FrameMs:percentile(.99),longestFrameMs:percentile(1),
   intervalsOver20ms:frames.filter(t=>t>20).length,intervalsOver40ms:frames.filter(t=>t>40).length,
   units:Number.isFinite(this.minActors)?[this.minActors,this.maxActors]:null,
   visible:Number.isFinite(this.minVisible)?[this.minVisible,this.maxVisible]:null,
   zoom:Number.isFinite(this.minZoom)?[this.minZoom,this.maxZoom]:null};
 }
}

export function installFrameCapture(section,dialog,context,runScenario){
 const capture=new FrameCapture(),key='projectwar.lastFrameCapture';
 const button=document.createElement('button'),details=document.createElement('details');
 const title=document.createElement('summary'),report=document.createElement('textarea');
 button.type='button';button.id='recordBattleFrames';button.textContent='关闭设置并记录 60 秒帧率';
 title.textContent='最近的帧率记录';report.readOnly=true;report.translate=false;report.rows=7;
 report.style.cssText='width:100%;box-sizing:border-box';details.append(title,report);
 try{report.value=localStorage.getItem(key)||'';}catch{}
 details.hidden=!report.value;section.append(button,details);
 const presetRow=document.createElement('div'),preset=document.createElement('select'),run=document.createElement('button');
 preset.id='benchmarkScenario';preset.setAttribute('aria-label','设备性能测试');
 for(const [id,title] of performanceScenarios)preset.add(new Option(title,id));
 run.id='runDeviceBenchmark';run.type='button';run.textContent='开始 60 秒设备测试';
 run.onclick=async()=>{
  if(run.disabled)return;
  run.disabled=true;
  try{await runScenario(preset.value);}finally{run.disabled=false;}
 };
 presetRow.append(preset,run);section.append(presetRow);
 function save(result){
  if(!result)return;
  report.value=JSON.stringify(result,null,2);details.hidden=false;
  try{localStorage.setItem(key,report.value);}catch{}
 }
 button.onclick=()=>{const info=context();if(!info)return;dialog.close();capture.start(info);};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)save(capture.finish('backgrounded'));});
 return {
  get active(){return capture.active;},
  startPreset(scenario){const info=context();if(info)capture.start({...info,scenario});},
  sample(...args){const result=capture.sample(...args);save(result);return result;},
  end(reason){save(capture.finish(reason));},
  open(inBattle,allowScenario=false){save(capture.finish('settings-opened'));button.hidden=!inBattle;presetRow.hidden=!allowScenario;}
 };
}
