import {IndexedBatch} from './indexed-batch.js';
import {GPUParticles} from './gpu-particles.js';
// WebGL 1 sprite batching for the battle world. DOM menus and HUD stay in Canvas 2D.
// Text is rasterized once; sprites, geometry and gradients are drawn directly by the GPU.
const VS=`attribute vec2 p;attribute vec2 uv;attribute vec4 color;attribute float textured;
uniform vec2 resolution;varying vec2 vUV;varying vec4 vColor;varying float vTextured;varying vec2 vPoint;
void main(){vUV=uv;vColor=color;vTextured=textured;vPoint=p;gl_Position=vec4(p/resolution*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);}`;
const FS=`precision mediump float;uniform sampler2D image;uniform float hue;uniform float silhouette;uniform float gradient;
uniform vec4 gLine;uniform vec3 gStart;uniform vec3 gInv0;uniform vec3 gInv1;uniform vec4 stops;uniform vec4 c0;uniform vec4 c1;uniform vec4 c2;uniform vec4 c3;
varying vec2 vUV;varying vec4 vColor;varying float vTextured;varying vec2 vPoint;
vec4 ramp(float t){vec4 c=mix(c0,c1,clamp((t-stops.x)/max(.0001,stops.y-stops.x),0.,1.));c=mix(c,c2,clamp((t-stops.y)/max(.0001,stops.z-stops.y),0.,1.));return mix(c,c3,clamp((t-stops.z)/max(.0001,stops.w-stops.z),0.,1.));}
void main(){vec4 c=vColor;if(vTextured>.5){c*=texture2D(image,vUV);if(abs(hue)>.001){float co=cos(hue),si=sin(hue);mat3 m=mat3(.213+.787*co-.213*si,.213-.213*co+.143*si,.213-.213*co-.787*si,.715-.715*co-.715*si,.715+.285*co+.140*si,.715-.715*co+.715*si,.072-.072*co+.928*si,.072-.072*co-.283*si,.072+.928*co+.072*si);c.rgb=clamp(m*c.rgb,0.,c.a);}}else if(gradient>.5){vec2 q=vec2(dot(gInv0,vec3(vPoint,1.)),dot(gInv1,vec3(vPoint,1.)));float t; if(gradient<1.5){t=dot(q-gLine.xy,gLine.zw)/max(.0001,dot(gLine.zw,gLine.zw));}else{vec2 v=q-gStart.xy,d=gLine.xy-gStart.xy;float dr=gLine.z-gStart.z,A=dot(d,d)-dr*dr,B=-2.*(dot(v,d)+gStart.z*dr),C=dot(v,v)-gStart.z*gStart.z;float disc=max(0.,B*B-4.*A*C);t=abs(A)<.0001?-C/B:(-B-sqrt(disc))/(2.*A);}vec4 g=ramp(t);c=vec4(g.rgb*g.a,g.a)*vColor;}if(silhouette>.5)c.rgb=vec3(0.);gl_FragColor=c;}`;
// Most sprite batches need no gradient, hue rotation or silhouette.
const SIMPLE_FS=`precision mediump float;uniform sampler2D image;
varying vec2 vUV;varying vec4 vColor;varying float vTextured;
void main(){vec4 c=vColor;if(vTextured>.5)c*=texture2D(image,vUV);gl_FragColor=c;}`;
const point=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
const defaults=()=>({m:[1,0,0,1,0,0],globalAlpha:1,globalCompositeOperation:'source-over',fillStyle:'#000',strokeStyle:'#000',lineWidth:1,lineCap:'butt',lineDashOffset:0,dash:[],imageSmoothingEnabled:true,filter:'none',silhouette:0,font:'10px sans-serif',textAlign:'start',textBaseline:'alphabetic',shadowBlur:0,shadowColor:'transparent'});
class Gradient{constructor(kind,args,m){this.kind=kind;this.args=args;this.m=[...m];this.stops=[];}addColorStop(at,color){this.stops.push([at,color]);this.stops.sort((a,b)=>a[0]-b[0]);}}
export class BattleGL {
 constructor(canvas,{mobile=false,trimSprites=false,onLost=()=>{},onRestored=()=>{}}={}){
  this.canvas=canvas;this.gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:mobile?'default':'high-performance'});if(!this.gl)throw Error('WebGL unavailable');
  this.trimSprites=trimSprites;this.mobile=mobile;this.maxPages=mobile?4:8;this.pageSize=Math.min(2112,this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE));this.state=defaults();this.stack=[];this.colors=new Map();this.textCache=new Map();this.measure=document.createElement('canvas').getContext('2d');this.vertices=new Float32Array(9*4*4096);this.frame=0;this.lost=false;
  for(const key of Object.keys(this.state).filter(k=>k!=='m'))Object.defineProperty(this,key,{get:()=>this.state[key],set:value=>this.state[key]=value});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.lost=true;this.count=0;onLost();});canvas.addEventListener('webglcontextrestored',()=>{this.lost=false;try{this.init();onRestored();}catch{this.lost=true;onLost();}});this.init();
 }
 init(){this.timerExtension=undefined;this.timerQuery=null;this.timerActive=false;this.timerAt=0;this.gpuMs=null;this.gpuSampleTime=0;this.particleRenderer=null;this.shadowLayer=null;this.waterPost=null;const gl=this.gl;const shader=(type,code)=>{const s=gl.createShader(type);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};const vs=shader(gl.VERTEX_SHADER,VS);
  const highp=gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER,gl.HIGH_FLOAT)?.precision;
  const attributes=['p','uv','color','textured'];
  const link=(fragment,locations)=>{
   const fs=shader(gl.FRAGMENT_SHADER,highp?fragment.replace('precision mediump','precision highp'):fragment);
   const program=gl.createProgram();
   gl.attachShader(program,vs);gl.attachShader(program,fs);
   if(locations)attributes.forEach((key,i)=>gl.bindAttribLocation(program,locations[i],key));
   gl.linkProgram(program);gl.deleteShader(fs);
   if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    const log=gl.getProgramInfoLog(program);gl.deleteProgram(program);throw Error(log);
   }
   return program;
  };
  this.indexedBatch=new IndexedBatch(gl,4096);
  this.program=link(FS);
  this.attributes=attributes.map(key=>gl.getAttribLocation(this.program,key));
  try{this.simpleProgram=link(SIMPLE_FS,this.attributes);}catch{this.simpleProgram=null;}
  gl.deleteShader(vs);
  this.simpleResolution=this.simpleProgram&&gl.getUniformLocation(this.simpleProgram,'resolution');
  this.resolutionWidth=0;this.resolutionHeight=0;
  gl.useProgram(this.program);
  this.uniforms=Object.fromEntries(['resolution','image','hue','silhouette','gradient','gLine','gStart','gInv0','gInv1','stops','c0','c1','c2','c3'].map(k=>[k,gl.getUniformLocation(this.program,k)]));this.buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.vertices.byteLength,gl.DYNAMIC_DRAW);
  this.restoreBindings();
  gl.enable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);gl.uniform1i(this.uniforms.image,0);this.terrainAtlas=null;this.terrainTextures=new Set();this.terrainBytes=0;this.pages=[];this.images=new WeakMap();this.halos=new WeakMap();this.count=0;this.batch=null;this.stats={drawCalls:0,quads:0,geometryUploadBytes:0,uploads:0,textureBytes:0};
 }
 bindTexture(texture){
  if(this.boundTexture===texture)return;
  this.gl.bindTexture(this.gl.TEXTURE_2D,texture);this.boundTexture=texture;
 }
 restoreBindings(){
  this.boundTexture=undefined;this.boundBlend=undefined;this.indexedBatch.boundIndices=null;
  this.lastHue=undefined;this.lastSilhouette=undefined;this.lastGradient=undefined;
  const gl=this.gl;
  gl.useProgram(this.program);this.boundProgram=this.program;
  gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
  this.spriteLayout=undefined;
  this.setSpriteLayout(false);
  gl.enable(gl.BLEND);
 }
 setSpriteLayout(compact){
  if(this.spriteLayout===compact)return;
  const gl=this.gl,[position,uv,color,textured]=this.attributes,stride=compact?16:36;
  gl.enableVertexAttribArray(position);gl.enableVertexAttribArray(uv);
  gl.vertexAttribPointer(position,2,gl.FLOAT,false,stride,0);
  gl.vertexAttribPointer(uv,2,gl.FLOAT,false,stride,8);
  if(compact){
   gl.disableVertexAttribArray(color);gl.vertexAttrib4f(color,1,1,1,1);
   gl.disableVertexAttribArray(textured);gl.vertexAttrib1f(textured,1);
  }else{
   gl.enableVertexAttribArray(color);gl.enableVertexAttribArray(textured);
   gl.vertexAttribPointer(color,4,gl.FLOAT,false,stride,16);
   gl.vertexAttribPointer(textured,1,gl.FLOAT,false,stride,32);
  }
  this.spriteLayout=compact;
 }
 waterPass(time){
 const gl=this.gl,w=this.canvas.width,h=this.canvas.height;
 if(!this.waterPost){const compile=(type,src)=>{const sh=gl.createShader(type);gl.shaderSource(sh,src);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;};
 const vs=compile(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 v;void main(){v=(p+1.)*.5;gl_Position=vec4(p,0.,1.);}');
 const fs=compile(gl.FRAGMENT_SHADER,'precision mediump float;uniform sampler2D scene;uniform float clock;uniform vec2 size;varying vec2 v;void main(){vec2 uv=v;uv.x+=(sin(v.y*38.+clock*1.8)+sin(v.y*79.-clock))*1.2/size.x;uv.y+=sin(v.x*31.+clock)*.7/size.y;vec4 c=texture2D(scene,clamp(uv,vec2(.001),vec2(.999)));gl_FragColor=vec4(c.rgb*vec3(.83,.96,1.),1.);}');
 const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.deleteShader(vs);gl.deleteShader(fs);
 this.waterPost={program,texture:gl.createTexture(),buffer:gl.createBuffer(),p:gl.getAttribLocation(program,'p'),clock:gl.getUniformLocation(program,'clock'),size:gl.getUniformLocation(program,'size'),scene:gl.getUniformLocation(program,'scene')};
 }
 const post=this.waterPost;gl.activeTexture(gl.TEXTURE0);this.bindTexture(post.texture);
 if(post.w!==w||post.h!==h){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,w,h,0,gl.RGB,gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);post.w=w;post.h=h;}
 gl.copyTexSubImage2D(gl.TEXTURE_2D,0,0,0,0,0,w,h);gl.useProgram(post.program);gl.disable(gl.BLEND);
 for(let i=0;i<4;i++)gl.disableVertexAttribArray(i);
 gl.bindBuffer(gl.ARRAY_BUFFER,post.buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STREAM_DRAW);gl.enableVertexAttribArray(post.p);gl.vertexAttribPointer(post.p,2,gl.FLOAT,false,0,0);gl.uniform1i(post.scene,0);gl.uniform1f(post.clock,time%1000);gl.uniform2f(post.size,w,h);gl.drawArrays(gl.TRIANGLES,0,6);this.restoreBindings();
 }
 drawGroundParticles(particles,time,visible){if(!this.particleRenderer){this.flush();try{this.particleRenderer=new GPUParticles(this);}catch(error){console.warn("GPU particles unavailable",error);this.particleRenderer={draw:()=>false};}this.restoreBindings();}return this.particleRenderer.draw(particles,time,visible);}
 beginShadowLayer(scale=1){
  if(this.lost)return false;this.flush();const gl=this.gl;
  const w=Math.max(1,Math.ceil(this.canvas.width*scale)),h=Math.max(1,Math.ceil(this.canvas.height*scale));
  if(!this.shadowLayer)this.shadowLayer={texture:gl.createTexture(),framebuffer:gl.createFramebuffer(),smooth:false};
  const target=this.shadowLayer,resized=target.w!==w||target.h!==h;this.bindTexture(target.texture);
  if(resized){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);target.w=w;target.h=h;target.smooth=false;}
  gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);
  if(resized){gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,target.texture,0);target.complete=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;}
  if(!target.complete){gl.bindFramebuffer(gl.FRAMEBUFFER,null);return false;}
  gl.viewport(0,0,w,h);
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);this.save();this.silhouette=1;return true;
 }
 endShadowLayer(alpha=.32){
  this.flush();this.gl.bindFramebuffer(this.gl.FRAMEBUFFER,null);this.gl.viewport(0,0,this.canvas.width,this.canvas.height);this.restore();this.save();this.setTransform(1,0,0,1,0,0);this.silhouette=0;this.globalAlpha=alpha;this.globalCompositeOperation='source-over';this.imageSmoothingEnabled=this.shadowLayer.w<this.canvas.width;this.prepare(this.shadowLayer);this.quad(0,0,this.canvas.width,this.canvas.height,[0,1,1,0],[1,1,1,1],1);this.flush();this.restore();
 }
 // Sample sparsely, and only read a completed query. Mobile drivers may omit this extension.
 beginGpuSample(now){
  if(this.timerExtension===undefined)this.timerExtension=this.gl.getExtension('EXT_disjoint_timer_query');
  const ext=this.timerExtension;
  if(!ext||this.lost||this.timerActive||now<this.timerAt)return;
  this.timerAt=now+250;
  if(this.timerQuery){
   if(!ext.getQueryObjectEXT(this.timerQuery,ext.QUERY_RESULT_AVAILABLE_EXT))return;
   this.gpuMs=this.gl.getParameter(ext.GPU_DISJOINT_EXT)?null:ext.getQueryObjectEXT(this.timerQuery,ext.QUERY_RESULT_EXT)/1e6;
   this.gpuSampleTime=now;ext.deleteQueryEXT(this.timerQuery);
  }
  this.timerQuery=ext.createQueryEXT();
  if(this.timerQuery){ext.beginQueryEXT(ext.TIME_ELAPSED_EXT,this.timerQuery);this.timerActive=true;}
 }
 endGpuSample(){
  if(this.timerActive&&!this.lost){this.timerExtension.endQueryEXT(this.timerExtension.TIME_ELAPSED_EXT);this.timerActive=false;}
  this.stats.gpuMs=this.gpuMs;this.stats.gpuSampleTime=this.gpuSampleTime;
 }
 updateResolution(){
  const gl=this.gl,w=this.canvas.width,h=this.canvas.height;
  if(w===this.resolutionWidth&&h===this.resolutionHeight)return;
  this.resolutionWidth=w;this.resolutionHeight=h;
  if(this.simpleProgram){gl.useProgram(this.simpleProgram);gl.uniform2f(this.simpleResolution,w,h);}
  gl.useProgram(this.program);gl.uniform2f(this.uniforms.resolution,w,h);this.boundProgram=this.program;
 }
 beginFrame(){if(this.lost)return;this.indexedBatch.reset();this.frame++;this.count=0;this.batch=null;this.state=defaults();this.stack.length=0;this.stats={drawCalls:0,quads:0,geometryUploadBytes:0,uploads:0,textureBytes:this.pages.length*this.pageSize*this.pageSize*4+this.terrainBytes};const gl=this.gl;gl.viewport(0,0,this.canvas.width,this.canvas.height);this.updateResolution();gl.clearColor(20/255,34/255,44/255,1);gl.clear(gl.COLOR_BUFFER_BIT);}
 endFrame(waterTime=null){this.flush();if(waterTime!==null)this.waterPass(waterTime);this.stats.textureBytes=this.pages.length*this.pageSize*this.pageSize*4+this.terrainBytes;this.stats.renderTargetBytes=(this.shadowLayer?.w||0)*(this.shadowLayer?.h||0)*4+(this.waterPost?.w||0)*(this.waterPost?.h||0)*3;}
 clear(){if(this.lost)return;this.indexedBatch.reset();this.count=0;this.gl.clearColor(20/255,34/255,44/255,1);this.gl.clear(this.gl.COLOR_BUFFER_BIT);}
 save(){this.stack.push({...this.state,m:[...this.state.m],dash:this.state.dash});}restore(){if(this.stack.length)this.state=this.stack.pop();}
 setTransform(a,b,c,d,e,f){this.state.m=typeof a==='object'?[a.a,a.b,a.c,a.d,a.e,a.f]:[a,b,c,d,e,f];}
 getTransform(){const[a,b,c,d,e,f]=this.state.m;return{a,b,c,d,e,f};}
 transform(a,b,c,d,e,f){const m=this.state.m,a0=m[0],b0=m[1],c0=m[2],d0=m[3];m[4]+=a0*e+c0*f;m[5]+=b0*e+d0*f;m[0]=a0*a+c0*b;m[1]=b0*a+d0*b;m[2]=a0*c+c0*d;m[3]=b0*c+d0*d;}
 translate(x,y){this.transform(1,0,0,1,x,y);}scale(x,y){this.transform(x,0,0,y,0,0);}rotate(a){this.transform(Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0);}
 setLineDash(dash){this.state.dash=dash.length%2?[...dash,...dash]:[...dash];}
 color(value){if(this.colors.has(value))return this.colors.get(value);const c=this.measure;c.fillStyle='#000';c.fillStyle=value;const normalized=c.fillStyle;let out;if(normalized[0]==='#'){let h=normalized.slice(1);if(h.length<=4)h=[...h].map(x=>x+x).join('');out=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255);out.push(h.length===8?parseInt(h.slice(6),16)/255:1);}else{const n=normalized.match(/[\d.]+/g)?.map(Number)||[0,0,0,0];out=[n[0]/255,n[1]/255,n[2]/255,n[3]??1];}if(this.colors.size>512)this.colors.clear();this.colors.set(value,out);return out;}
 newPage(){const gl=this.gl;this.flush();let page;if(this.pages.length<this.maxPages){page={texture:gl.createTexture(),generation:0};this.pages.push(page);}else{page=this.pages.reduce((a,b)=>a.used<b.used?a:b);page.generation++;}this.bindTexture(page.texture);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,this.pageSize,this.pageSize,0,gl.RGBA,gl.UNSIGNED_BYTE,null);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);Object.assign(page,{x:1,y:1,row:0,used:this.frame,smooth:true});return page;}
 // Immutable baked map tiles already include a two-pixel source gutter.
 // At distant zoom, several adjacent tiles can share a single GPU submission.
 packedTerrain(image,w,h){
  const gl=this.gl;
  if(!this.terrainAtlas){
   const width=Math.min(2048,this.pageSize),height=Math.min(1024,this.pageSize);
   if(this.terrainBytes+width*height*4>48*1024*1024)return null;
   const page={texture:gl.createTexture(),smooth:false};
   this.bindTexture(page.texture);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
   for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
   this.terrainAtlas={page,width,height,x:0,y:0,rowHeight:0};
   this.terrainBytes+=width*height*4;
  }
  const atlas=this.terrainAtlas;
  let x=atlas.x,y=atlas.y;
  if(x+w>atlas.width){x=0;y+=atlas.rowHeight;}
  if(y+h>atlas.height)return null;
  if(x===0)atlas.rowHeight=0;
  const source=document.createElement('canvas');source.width=w;source.height=h;
  source.getContext('2d').drawImage(image,0,0,w,h);
  this.bindTexture(atlas.page.texture);
  gl.texSubImage2D(gl.TEXTURE_2D,0,x,y,gl.RGBA,gl.UNSIGNED_BYTE,source);
  atlas.x=x+w;atlas.y=y;atlas.rowHeight=Math.max(atlas.rowHeight,h);
  this.stats.uploads++;
  return {page:atlas.page,x,y,w,h,sourceX:0,sourceY:0,sourceW:image.width,sourceH:image.height,textureWidth:atlas.width,textureHeight:atlas.height};
 }
 // Map blocks have independent, bounded residency; dynamic sprites cannot evict them.
 terrainTexture(image,density){
  const ratio=Math.min(1,(this.pageSize-2)/Math.max(image.width,image.height),2**Math.ceil(Math.log2(Math.max(.125,density)))),w=Math.ceil(image.width*ratio),h=Math.ceil(image.height*ratio),version=image.renderVersion??image.destroyedKey??0;
  let records=this.images.get(image);if(!records){records=new Map();this.images.set(image,records);}if(image.bakedTerrain && ratio<=.25 && !this.state.imageSmoothingEnabled){
   const key='tile:'+ratio;
   if(!records.has(key)){this.flush();records.set(key,this.packedTerrain(image,w,h));}
   const packed=records.get(key);if(packed)return packed;
  }
  let r=records.get('terrain');
  if(r&&this.terrainTextures.has(r)&&r.w===w&&r.h===h&&r.version===version&&r.sourceW===image.width&&r.sourceH===image.height){r.page.used=this.frame;return r;}
  this.flush();const gl=this.gl;
  if(r&&this.terrainTextures.delete(r)){gl.deleteTexture(r.page.texture);this.terrainBytes-=r.w*r.h*4;}
  const budget=48*1024*1024;
  while(this.terrainBytes+w*h*4>budget&&this.terrainTextures.size){let oldest;for(const item of this.terrainTextures)if(!oldest||item.page.used<oldest.page.used)oldest=item;gl.deleteTexture(oldest.page.texture);this.terrainTextures.delete(oldest);this.terrainBytes-=oldest.w*oldest.h*4;}
  let source=image;if(ratio!==1){source=document.createElement('canvas');source.width=w;source.height=h;const ctx=source.getContext('2d');ctx.imageSmoothingEnabled=true;ctx.drawImage(image,0,0,w,h);}
  const page={texture:gl.createTexture(),used:this.frame,smooth:true};this.bindTexture(page.texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
  r={page,version,w,h,x:0,y:0,sourceX:0,sourceY:0,sourceW:image.width,sourceH:image.height,textureWidth:w,textureHeight:h};this.terrainTextures.add(r);this.terrainBytes+=w*h*4;records.set('terrain',r);this.stats.uploads++;return r;
 }
 texture(image,sx,sy,sw,sh){let records=this.images.get(image);if(!records){records=new Map();this.images.set(image,records);}const max=this.pageSize-2,whole=image.width<=max&&image.height<=max;const key=whole?'whole':`${sx},${sy},${sw},${sh}`,version=image.renderVersion??image.destroyedKey??0;let r=records.get(key);if(r&&r.generation===r.page.generation&&r.version===version&&r.sourceWidth===image.width&&r.sourceHeight===image.height){r.page.used=this.frame;return r;}
  if(r&&whole&&r.generation===r.page.generation&&r.sourceWidth===image.width&&r.sourceHeight===image.height&&r.w===image.width&&r.h===image.height){this.flush();const gl=this.gl;this.bindTexture(r.page.texture);gl.texSubImage2D(gl.TEXTURE_2D,0,r.x,r.y,gl.RGBA,gl.UNSIGNED_BYTE,image);r.version=version;r.page.used=this.frame;this.stats.uploads++;return r;}
  const sourceX=whole?0:sx,sourceY=whole?0:sy,sourceW=whole?image.width:sw,sourceH=whole?image.height:sh,ratio=Math.min(1,max/sourceW,max/sourceH),w=Math.max(1,Math.ceil(sourceW*ratio)),h=Math.max(1,Math.ceil(sourceH*ratio));
  let page=this.pages.find(p=>p.x+w+1<=this.pageSize&&p.y+h+1<=this.pageSize);if(!page){page=this.pages.find(p=>p.y+p.row+h+2<=this.pageSize);if(page){page.y+=page.row+2;page.x=1;page.row=0;}}if(!page)page=this.newPage();this.flush();
  let source=image;if(!whole||ratio!==1){const tmp=document.createElement('canvas');tmp.width=w;tmp.height=h;tmp.getContext('2d').drawImage(image,sourceX,sourceY,sourceW,sourceH,0,0,w,h);source=tmp;}
  const gl=this.gl;this.bindTexture(page.texture);gl.texSubImage2D(gl.TEXTURE_2D,0,page.x,page.y,gl.RGBA,gl.UNSIGNED_BYTE,source);this.stats.uploads++;r={page,generation:page.generation,version,sourceWidth:image.width,sourceHeight:image.height,x:page.x,y:page.y,w,h,sourceX,sourceY,sourceW,sourceH};page.x+=w+2;page.row=Math.max(page.row,h);page.used=this.frame;records.set(key,r);return r;
 }
 prepare(texture,gradient=null,hueOverride=null){const shape=!texture,silhouette=this.silhouette||0,hue=hueOverride??(texture?Number(this.filter?.match(/hue-rotate\(([-\d.]+)/)?.[1]||0)*Math.PI/180:this.batch?.hue||0),blend=this.globalCompositeOperation,smooth=texture?this.imageSmoothingEnabled:this.batch?.smooth??this.imageSmoothingEnabled;texture??=this.batch?.texture||this.pages[0]||this.newPage();if(this.batch&&(this.batch.texture!==texture||this.batch.gradient!==gradient||this.batch.hue!==hue||this.batch.silhouette!==silhouette||this.batch.blend!==blend||this.batch.smooth!==smooth))this.flush();if(!this.batch)this.batch={texture,gradient,hue,silhouette,blend,smooth};if(this.count+36>this.vertices.length)this.flush();if(!this.batch)this.batch={texture,gradient,hue,silhouette,blend,smooth};if(shape)this.batch.mixedVertices=true;}
 vertex(x,y,u,v,color,textured){const m=this.state.m,a=color[3]*Math.max(0,Math.min(1,this.globalAlpha)),out=this.vertices;let i=this.count;out[i++]=m[0]*x+m[2]*y+m[4];out[i++]=m[1]*x+m[3]*y+m[5];out[i++]=u;out[i++]=v;out[i++]=color[0]*a;out[i++]=color[1]*a;out[i++]=color[2]*a;out[i++]=a;out[i++]=textured;this.count=i;}

 triangle(points,color,gradient=null){this.prepare(null,gradient);this.indexedBatch.triangle(this.count/9);for(const p of points)this.vertex(p[0],p[1],0,0,color,0);}
 quad(x,y,w,h,uv,color,textured=0){
  const m=this.state.m,out=this.vertices,alpha=color[3]*Math.max(0,Math.min(1,this.state.globalAlpha));
  const x0=m[0]*x+m[2]*y+m[4],y0=m[1]*x+m[3]*y+m[5],wx=m[0]*w,wy=m[1]*w,hx=m[2]*h,hy=m[3]*h;
  const red=color[0]*alpha,green=color[1]*alpha,blue=color[2]*alpha;let n=this.count;
  if(textured!==1||alpha!==1||red!==1||green!==1||blue!==1)this.batch.mixedVertices=true;
  this.indexedBatch.quad(n/9);
  out[n++]=x0;out[n++]=y0;out[n++]=uv[0];out[n++]=uv[1];out[n++]=red;out[n++]=green;out[n++]=blue;out[n++]=alpha;out[n++]=textured;
  out[n++]=x0+wx;out[n++]=y0+wy;out[n++]=uv[2];out[n++]=uv[1];out[n++]=red;out[n++]=green;out[n++]=blue;out[n++]=alpha;out[n++]=textured;
  out[n++]=x0+wx+hx;out[n++]=y0+wy+hy;out[n++]=uv[2];out[n++]=uv[3];out[n++]=red;out[n++]=green;out[n++]=blue;out[n++]=alpha;out[n++]=textured;
  out[n++]=x0+hx;out[n++]=y0+hy;out[n++]=uv[0];out[n++]=uv[3];out[n++]=red;out[n++]=green;out[n++]=blue;out[n++]=alpha;out[n++]=textured;
  this.count=n;this.stats.quads++;
 }

 // Common skeleton layer path: one matrix composition, no state-stack/array churn.
 drawLayer(image,sx,sw,sh,t,alpha=1,hue=0,hoverScale=1){
  if(this.lost||!image?.width||!image?.height||alpha<=0)return;
  const state=this.state,parent=state.m,m=this.layerMatrix||(this.layerMatrix=[0,0,0,0,0,0]);
  if(t.trigRotation!==t.rotation){t.trigRotation=t.rotation;t.cos=Math.cos(t.rotation);t.sin=Math.sin(t.rotation);}const co=t.cos,si=t.sin,xs=t.scaleX*hoverScale,ys=t.scaleY*hoverScale;
  m[0]=(parent[0]*co+parent[2]*si)*xs;m[1]=(parent[1]*co+parent[3]*si)*xs;
  m[2]=(-parent[0]*si+parent[2]*co)*ys;m[3]=(-parent[1]*si+parent[3]*co)*ys;
  m[4]=parent[0]*t.x+parent[2]*t.y+parent[4];m[5]=parent[1]*t.x+parent[3]*t.y+parent[5];
  const ex=(Math.abs(m[0]*sw)+Math.abs(m[2]*sh))*.5,ey=(Math.abs(m[1]*sw)+Math.abs(m[3]*sh))*.5;
  if(m[4]+ex<0||m[5]+ey<0||m[4]-ex>this.canvas.width||m[5]-ey>this.canvas.height)return;
  let left=0,top=0,width=sw,height=sh;
  const trimmed=this.trimSprites&&image.spriteBounds?.[image.width/sw];
  if(trimmed){
   const index=sx/sw*4;
   left=trimmed[index];top=trimmed[index+1];width=trimmed[index+2];height=trimmed[index+3];
   if(!width||!height)return;
  }
  const r=this.texture(image,sx,0,sw,sh),u=(r.x+(sx+left-r.sourceX)/r.sourceW*r.w)/this.pageSize,v=(r.y+(top-r.sourceY)/r.sourceH*r.h)/this.pageSize;
  const uv=this.layerUV||(this.layerUV=[0,0,0,0]);uv[0]=u;uv[1]=v;uv[2]=u+width/r.sourceW*r.w/this.pageSize;uv[3]=v+height/r.sourceH*r.h/this.pageSize;
  const oldAlpha=state.globalAlpha;state.m=m;state.globalAlpha=alpha;
  this.prepare(r.page,null,hue? hue*Math.PI/180:state.filter==='none'?0:null);this.quad(-sw/2+left,-sh/2+top,width,height,uv,this.white||(this.white=[1,1,1,1]),1);
  state.m=parent;state.globalAlpha=oldAlpha;
 }

 drawImage(image,...args){if(this.lost||!image?.width||!image?.height||this.globalAlpha<=0)return;let sx=0,sy=0,sw=image.width,sh=image.height,dx,dy,dw,dh;if(args.length===2){[dx,dy]=args;dw=sw;dh=sh;}else if(args.length===4)[dx,dy,dw,dh]=args;else[sx,sy,sw,sh,dx,dy,dw,dh]=args;if(!sw||!sh||!dw||!dh)return;
  const m=this.state.m,cx=m[0]*(dx+dw*.5)+m[2]*(dy+dh*.5)+m[4],cy=m[1]*(dx+dw*.5)+m[3]*(dy+dh*.5)+m[5],ex=(Math.abs(m[0]*dw)+Math.abs(m[2]*dh))*.5,ey=(Math.abs(m[1]*dw)+Math.abs(m[3]*dh))*.5;if(cx+ex<0||cy+ey<0||cx-ex>this.canvas.width||cy-ey>this.canvas.height)return;
  if(this.shadowBlur>0&&this.color(this.shadowColor)[3]>0){
   const blur=Math.max(.25,Math.round(this.shadowBlur/Math.max(.01,Math.hypot(this.state.m[0],this.state.m[1]))*4)/4),pad=Math.ceil(blur*2),key=[sx,sy,sw,sh,dw,dh,blur,this.shadowColor].join(',');let cache=this.halos.get(image);if(!cache){cache=new Map();this.halos.set(image,cache);}let halo=cache.get(key);
   if(!halo){halo=document.createElement('canvas');halo.width=Math.ceil(Math.abs(dw))+pad*2;halo.height=Math.ceil(Math.abs(dh))+pad*2;const b=halo.getContext('2d');b.shadowBlur=blur;b.shadowColor=this.shadowColor;b.drawImage(image,sx,sy,sw,sh,pad,pad,Math.abs(dw),Math.abs(dh));if(cache.size>=128)cache.delete(cache.keys().next().value);cache.set(key,halo);}
   const saved=this.shadowBlur;this.shadowBlur=0;this.drawImage(halo,dx-pad,dy-pad);this.shadowBlur=saved;return;
  }
  const r=image.terrainTexture?this.terrainTexture(image,Math.max(Math.hypot(m[0],m[1])*Math.abs(dw/sw),Math.hypot(m[2],m[3])*Math.abs(dh/sh))):this.texture(image,sx,sy,sw,sh),tw=r.textureWidth||this.pageSize,th=r.textureHeight||this.pageSize,u=(r.x+(sx-r.sourceX)/r.sourceW*r.w)/tw,v=(r.y+(sy-r.sourceY)/r.sourceH*r.h)/th;const uv=this.imageUV||(this.imageUV=[0,0,0,0]);uv[0]=u;uv[1]=v;uv[2]=u+sw/r.sourceW*r.w/tw;uv[3]=v+sh/r.sourceH*r.h/th;this.prepare(r.page);this.quad(dx,dy,dw,dh,uv,this.white||(this.white=[1,1,1,1]),1);
 }
 flush(){if(!this.count||this.lost){this.count=0;this.batch=null;return;}const gl=this.gl,b=this.batch,u=this.uniforms;this.bindTexture(b.texture.texture);if(b.texture.smooth!==b.smooth){gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,b.smooth?gl.LINEAR:gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,b.smooth?gl.LINEAR:gl.NEAREST);b.texture.smooth=b.smooth;}const blend=b.blend==='lighter'?gl.ONE:gl.ONE_MINUS_SRC_ALPHA;
  if(this.boundBlend!==blend){gl.blendFunc(gl.ONE,blend);this.boundBlend=blend;}
  const program=this.simpleProgram&&!b.gradient&&!b.silhouette&&!b.hue?this.simpleProgram:this.program;
  if(program!==this.boundProgram){gl.useProgram(program);this.boundProgram=program;}
  if(program===this.program){
   const silhouette=b.silhouette||0,gradient=b.gradient?.kind||0;
   if(this.lastHue!==b.hue){gl.uniform1f(u.hue,b.hue);this.lastHue=b.hue;}
   if(this.lastSilhouette!==silhouette){gl.uniform1f(u.silhouette,silhouette);this.lastSilhouette=silhouette;}
   if(this.lastGradient!==gradient){gl.uniform1f(u.gradient,gradient);this.lastGradient=gradient;}
  }
  if(b.gradient){const g=b.gradient,m=g.m,det=m[0]*m[3]-m[1]*m[2];gl.uniform3f(u.gInv0,m[3]/det,-m[2]/det,(m[2]*m[5]-m[3]*m[4])/det);gl.uniform3f(u.gInv1,-m[1]/det,m[0]/det,(m[1]*m[4]-m[0]*m[5])/det);const a=g.args;gl.uniform3f(u.gStart,a[0],a[1],a[2]);gl.uniform4f(u.gLine,...(g.kind===1?[a[0],a[1],a[2]-a[0],a[3]-a[1]]:[a[3],a[4],a[5],0]));const stops=g.stops.length?g.stops:[[0,'transparent']];const selected=[0,1,2,3].map(i=>stops[Math.min(i,stops.length-1)]);gl.uniform4fv(u.stops,selected.map(s=>s[0]));selected.forEach((s,i)=>gl.uniform4fv(u['c'+i],this.color(s[1])));}
  // Plain sprites all carry the same white tint and texture flag. Supply
  // those constants once, keeping positions and UVs at full float precision.
  const compact=!b.mixedVertices&&this.count>=9*48;
  this.setSpriteLayout(compact);
  let length=this.count;
  if(compact){
   const v=this.vertices;let dst=0;
   for(let src=0;src<this.count;src+=9){
    v[dst++]=v[src];v[dst++]=v[src+1];v[dst++]=v[src+2];v[dst++]=v[src+3];
   }
   length=dst;
  }
  gl.bufferSubData(gl.ARRAY_BUFFER,0,this.vertices.subarray(0,length));this.stats.geometryUploadBytes+=length*4;this.indexedBatch.draw(this.stats);this.stats.drawCalls++;this.count=0;this.batch=null;
 }
 fillRect(x,y,w,h){const g=this.fillStyle instanceof Gradient?this.fillStyle:null;this.prepare(null,g);this.quad(x,y,w,h,[0,0,0,0],g?[1,1,1,1]:this.color(this.fillStyle));}
 strokeRect(x,y,w,h){this.beginPath();this.rect(x,y,w,h);this.stroke();}
 beginPath(){this.paths=[];this.current=null;}moveTo(x,y){this.current=[[x,y]];(this.paths??=[]).push(this.current);}lineTo(x,y){if(!this.current)this.moveTo(x,y);else this.current.push([x,y]);}closePath(){if(this.current?.length)this.current.closed=true;}
 rect(x,y,w,h){this.moveTo(x,y);this.lineTo(x+w,y);this.lineTo(x+w,y+h);this.lineTo(x,y+h);this.closePath();}
 arc(x,y,r,start,end,ccw=false){this.ellipse(x,y,r,r,0,start,end,ccw);}
 ellipse(x,y,rx,ry,rotation,start,end,ccw=false){let span=end-start;if(Math.abs(span)>=Math.PI*2)span=(ccw?-1:1)*Math.PI*2;else if(ccw&&span>0)span-=Math.PI*2;else if(!ccw&&span<0)span+=Math.PI*2;const pixels=Math.max(rx,ry)*Math.hypot(this.state.m[0],this.state.m[1]),n=Math.max(4,Math.min(128,Math.ceil(Math.abs(span)*Math.sqrt(Math.max(1,pixels)))));const co=Math.cos(rotation),si=Math.sin(rotation);for(let i=0;i<=n;i++){const a=start+span*i/n,px=rx*Math.cos(a),py=ry*Math.sin(a);this.lineTo(x+px*co-py*si,y+px*si+py*co);}}
 quadraticCurveTo(cx,cy,x,y){
  const p=this.current?.at(-1)||[0,0];
  // Bound subdivision cost for per-frame melee ribbons, while matching Canvas paths.
  const bend=Math.hypot(p[0]-2*cx+x,p[1]-2*cy+y),scale=Math.hypot(this.state.m[0],this.state.m[1]);
  const steps=Math.max(2,Math.min(12,Math.ceil(Math.sqrt(bend*scale))));
  for(let i=1;i<=steps;i++){const t=i/steps,s=1-t;this.lineTo(s*s*p[0]+2*s*t*cx+t*t*x,s*s*p[1]+2*s*t*cy+t*t*y);}
 }
 bezierCurveTo(x1,y1,x2,y2,x,y){const p=this.current?.at(-1)||[0,0];for(let i=1;i<=16;i++){const t=i/16,s=1-t;this.lineTo(s*s*s*p[0]+3*s*s*t*x1+3*s*t*t*x2+t*t*t*x,s*s*s*p[1]+3*s*s*t*y1+3*s*t*t*y2+t*t*t*y);}}
 // Paired ribbon edges have known topology: triangulate a smooth strip in linear time.
 // Generic concave polygons still use fill(); avoid ear-clipping every trail every frame.
 drawRibbonTexture(left,right,image,from,to){
  if(left.length<2)return;
  const texture=this.terrainTexture(image,1).page,m=this.state.m,out=this.vertices,alpha=Math.max(0,Math.min(1,this.state.globalAlpha));
  const dx=to.x-from.x,dy=to.y-from.y,den=dx*dx+dy*dy||1;
  const vertex=(x,y,v)=>{let n=this.count;out[n++]=m[0]*x+m[2]*y+m[4];out[n++]=m[1]*x+m[3]*y+m[5];out[n++]=((x-from.x)*dx+(y-from.y)*dy)/den;out[n++]=v;out[n++]=alpha;out[n++]=alpha;out[n++]=alpha;out[n++]=alpha;out[n++]=1;this.count=n;};
  let ax=left[0].x,ay=left[0].y,bx=right[0].x,by=right[0].y;const scale=Math.hypot(m[0],m[1]),smooth=this.state.imageSmoothingEnabled;this.state.imageSmoothingEnabled=true;
  const emit=(x,y,u,v)=>{this.prepare(texture);this.indexedBatch.quad(this.count/9);vertex(x,y,0);vertex(ax,ay,0);vertex(bx,by,1);vertex(u,v,1);ax=x;ay=y;bx=u;by=v;};
  for(let i=1;i<left.length-1;i++){const lax=ax,lay=ay,lbx=bx,lby=by,ca=left[i],cb=right[i],eax=(ca.x+left[i+1].x)/2,eay=(ca.y+left[i+1].y)/2,ebx=(cb.x+right[i+1].x)/2,eby=(cb.y+right[i+1].y)/2,bend=Math.max(Math.hypot(lax-2*ca.x+eax,lay-2*ca.y+eay),Math.hypot(lbx-2*cb.x+ebx,lby-2*cb.y+eby)),steps=Math.max(2,Math.min(12,Math.ceil(Math.sqrt(bend*scale))));
   for(let j=1;j<=steps;j++){const t=j/steps,s=1-t;emit(s*s*lax+2*s*t*ca.x+t*t*eax,s*s*lay+2*s*t*ca.y+t*t*eay,s*s*lbx+2*s*t*cb.x+t*t*ebx,s*s*lby+2*s*t*cb.y+t*t*eby);}
  }emit(left.at(-1).x,left.at(-1).y,right.at(-1).x,right.at(-1).y);this.state.imageSmoothingEnabled=smooth;
 }
 fillRibbon(left,right){
  if(left.length<2||left.length!==right.length)return;
  const g=this.fillStyle instanceof Gradient?this.fillStyle:null,c=g?[1,1,1,1]:this.color(this.fillStyle);
  // Two-stop exhaust fades are vertex colors, so independent trails share a draw.
  const fade=g?.kind===1&&g.stops.length===2&&g.stops[0][0]===0&&g.stops[0][1]==='transparent'&&g.stops[1][0]===1&&g.m.every((v,i)=>v===this.state.m[i]);
  const tint=fade?this.color(g.stops[1][1]):null,m=this.state.m,out=this.vertices,alpha=Math.max(0,Math.min(1,this.state.globalAlpha));
  const gx=fade?g.args[2]-g.args[0]:0,gy=fade?g.args[3]-g.args[1]:0,den=gx*gx+gy*gy||1;
  const vertex=(x,y)=>{let a=alpha*c[3],r=c[0],b=c[2],green=c[1];if(fade){const t=Math.max(0,Math.min(1,((x-g.args[0])*gx+(y-g.args[1])*gy)/den));a=alpha*t*tint[3];r=tint[0]*t;green=tint[1]*t;b=tint[2]*t;}let n=this.count;out[n++]=m[0]*x+m[2]*y+m[4];out[n++]=m[1]*x+m[3]*y+m[5];out[n++]=0;out[n++]=0;out[n++]=r*a;out[n++]=green*a;out[n++]=b*a;out[n++]=a;out[n++]=0;this.count=n;};
  let ax=left[0].x,ay=left[0].y,bx=right[0].x,by=right[0].y;const scale=Math.hypot(m[0],m[1]);
  const emit=(x,y,u,v)=>{this.prepare(null,fade?null:g);this.indexedBatch.quad(this.count/9);vertex(x,y);vertex(ax,ay);vertex(bx,by);vertex(u,v);ax=x;ay=y;bx=u;by=v;};
  for(let i=1;i<left.length-1;i++){
   const lax=ax,lay=ay,lbx=bx,lby=by,ca=left[i],cb=right[i],eax=(ca.x+left[i+1].x)/2,eay=(ca.y+left[i+1].y)/2,ebx=(cb.x+right[i+1].x)/2,eby=(cb.y+right[i+1].y)/2;
   const bend=Math.max(Math.hypot(lax-2*ca.x+eax,lay-2*ca.y+eay),Math.hypot(lbx-2*cb.x+ebx,lby-2*cb.y+eby));
   const steps=Math.max(2,Math.min(12,Math.ceil(Math.sqrt(bend*scale))));
   for(let j=1;j<=steps;j++){const t=j/steps,s=1-t;emit(s*s*lax+2*s*t*ca.x+t*t*eax,s*s*lay+2*s*t*ca.y+t*t*eay,s*s*lbx+2*s*t*cb.x+t*t*ebx,s*s*lby+2*s*t*cb.y+t*t*eby);}
  }
  emit(left.at(-1).x,left.at(-1).y,right.at(-1).x,right.at(-1).y);
 }

 fill(){const g=this.fillStyle instanceof Gradient?this.fillStyle:null,c=g?[1,1,1,1]:this.color(this.fillStyle);for(const original of this.paths||[]){const p=original.slice();if(p.length>2&&Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1])<.001)p.pop();if(p.length<3)continue;const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);let area=0;for(let i=0;i<p.length;i++)area+=p[i][0]*p[(i+1)%p.length][1]-p[(i+1)%p.length][0]*p[i][1];const sign=area>=0?1:-1;if(p.every((v,i)=>cross(v,p[(i+1)%p.length],p[(i+2)%p.length])*sign>=-1e-8)){for(let i=1;i<p.length-1;i++)this.triangle([p[0],p[i],p[i+1]],c,g);continue;}let guard=p.length*p.length;while(p.length>2&&guard-->0){let found=false;for(let i=0;i<p.length;i++){const a=p[(i+p.length-1)%p.length],b=p[i],c1=p[(i+1)%p.length];if(cross(a,b,c1)*sign<=1e-8)continue;if(p.some(v=>v!==a&&v!==b&&v!==c1&&cross(a,b,v)*sign>0&&cross(b,c1,v)*sign>0&&cross(c1,a,v)*sign>0))continue;this.triangle([a,b,c1],c,g);p.splice(i,1);found=true;break;}if(!found)break;}}}
 stroke(){const g=this.strokeStyle instanceof Gradient?this.strokeStyle:null,c=g?[1,1,1,1]:this.color(this.strokeStyle),half=this.lineWidth/2,dash=this.state.dash,total=dash.reduce((a,b)=>a+b,0);const segment=(a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);if(!len)return;const x=-dy/len*half,y=dx/len*half;this.prepare(null,g);this.indexedBatch.quad(this.count/9);this.vertex(b[0]+x,b[1]+y,0,0,c,0);this.vertex(a[0]+x,a[1]+y,0,0,c,0);this.vertex(a[0]-x,a[1]-y,0,0,c,0);this.vertex(b[0]-x,b[1]-y,0,0,c,0);};for(const p of this.paths||[]){let distance=this.lineDashOffset;for(let i=1;i<p.length+(p.closed?1:0);i++){const a=p[i-1],b=p[i%p.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!total){segment(a,b);continue;}let walked=0;while(walked<len){let position=((distance+walked)%total+total)%total,index=0;while(index<dash.length-1&&position>=dash[index])position-=dash[index++];const n=Math.min(len-walked,Math.max(.001,dash[index]-position));if(index%2===0)segment([a[0]+(b[0]-a[0])*walked/len,a[1]+(b[1]-a[1])*walked/len],[a[0]+(b[0]-a[0])*(walked+n)/len,a[1]+(b[1]-a[1])*(walked+n)/len]);walked+=n;}distance+=len;}}}
 createLinearGradient(...args){return new Gradient(1,args,this.state.m);}createRadialGradient(...args){return new Gradient(2,args,this.state.m);}
 fillText(text,x,y){const key=JSON.stringify([String(text),this.font,this.fillStyle]),c=this.measure;let tile=this.textCache.get(key);if(!tile){c.font=this.font;const metrics=c.measureText(String(text)),size=parseFloat(this.font.match(/[\d.]+px/)?.[0])||16,ascent=Math.ceil(metrics.actualBoundingBoxAscent||size),descent=Math.ceil(metrics.actualBoundingBoxDescent||size*.25);const image=document.createElement('canvas');image.width=Math.ceil(Math.max(metrics.width,(metrics.actualBoundingBoxLeft||0)+(metrics.actualBoundingBoxRight||0)))+4;image.height=ascent+descent+4;const brush=image.getContext('2d');brush.font=this.font;brush.fillStyle=this.fillStyle;brush.fillText(String(text),2,ascent+2);tile={image,width:metrics.width,ascent,descent};if(this.textCache.size>=256)this.textCache.delete(this.textCache.keys().next().value);this.textCache.set(key,tile);}const offset=this.textAlign==='center'?tile.width/2:['right','end'].includes(this.textAlign)?tile.width:0,baseline=this.textBaseline==='middle'?(tile.ascent-tile.descent)/2:this.textBaseline==='top'?tile.ascent:this.textBaseline==='bottom'?-tile.descent:0;this.drawImage(tile.image,x-offset-2,y-tile.ascent-2+baseline);}
}
