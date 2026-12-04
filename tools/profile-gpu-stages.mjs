// Installed only in instrumented benchmark pages. Query one section at a time
// and read asynchronous driver results. A stage boundary can split a sprite batch.
export function installGpuStageProfiler(){
 const names=['terrain','shadows','units and canopies','projectiles and effects','labels'];
 let query=null,active=false,index=0,next=0,ready=false,invalid=0,supported=null;
 const samples=Object.fromEntries(names.map(name=>[name,[]]));
 const advance=()=>{index=(index+1)%names.length;next=performance.now()+160;};
 window.benchGpu={
  reset(){ready=true;for(const values of Object.values(samples))values.length=0;invalid=0;},
  data(){return {supported,disjointSamples:invalid,samples};},
  begin(renderer,name){
   if(!ready||!renderer||renderer.lost||name!==names[index]||active)return;
   const gl=renderer.gl,ext=gl.getExtension('EXT_disjoint_timer_query');
   supported=Boolean(ext);if(!ext)return;
   if(query){
    if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
     invalid++;ext.deleteQueryEXT(query);query=null;advance();return;
    }
    if(!ext.getQueryObjectEXT(query,ext.QUERY_RESULT_AVAILABLE_EXT))return;
    samples[name].push(ext.getQueryObjectEXT(query,ext.QUERY_RESULT_EXT)/1e6);
    ext.deleteQueryEXT(query);query=null;advance();return;
   }
   if(performance.now()<next)return;
   renderer.flush();
   query=ext.createQueryEXT();
   if(query){ext.beginQueryEXT(ext.TIME_ELAPSED_EXT,query);active=true;}
  },
  end(renderer,name){
   if(!active||name!==names[index])return;
   renderer.flush();
   const ext=renderer.gl.getExtension('EXT_disjoint_timer_query');
   ext.endQueryEXT(ext.TIME_ELAPSED_EXT);active=false;
  }
 };
}

export function insertGpuStages(source){
 const stages=[
  ['terrain','  drawBattleMap(ctx, data.battleMap','  const presentationBounds='],
  ['shadows','  const gpuShadows=','  const visibleProjectiles ='],
  ['units and canopies','  for(const band of [0,1,2]) {','  projectileTrails.draw('],
  ['projectiles and effects','  projectileTrails.draw(','  waterEnvironment.overlay('],
  ['labels','  const labelDensity=','  if(gpu){ctx.flush();']
 ];
 // At a shared boundary, close the old query before opening the next one.
 const hooks=new Map();
 for(const [name,start,end] of stages){
  for(const [point,action] of [[start,'begin'],[end,'end']]){
   if(source.split(point).length!==2)throw Error('Ambiguous GPU stage boundary: '+point);
   const calls=hooks.get(point)||[];
   const call='  if(gpu)window.benchGpu.'+action+'(battleGL,'+JSON.stringify(name)+');\n';
   if(action==='end')calls.unshift(call);else calls.push(call);
   hooks.set(point,calls);
  }
 }
 for(const [point,calls] of hooks)source=source.replace(point,calls.join('')+point);
 return source;
}
