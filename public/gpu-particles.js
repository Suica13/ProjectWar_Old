// Fixed-function particle motion runs in the vertex shader; one instance per
// landing spark replaces per-frame JS paths, trigonometry and tiny draw commands.
const VS=`attribute vec3 corner;attribute vec4 originVelocity;attribute vec4 directionStart;attribute vec2 lifeWidth;
uniform vec2 resolution;uniform mat3 matrix;uniform float clock;uniform float opacity;varying vec4 tint;
vec2 position(float age){float drag=(1.-exp(-2.6*age))/2.6,wave=sin(age*14.)*9.*exp(-age*3.);return originVelocity.xy+originVelocity.zw*drag+directionStart.xy*wave-vec2(0.,max(0.,directionStart.z*age-180.*age*age));}
void main(){float age=clock-directionStart.w,life=lifeWidth.x,width=lifeWidth.y;float alpha=age<0.||age>=life?0.:pow(max(0.,1.-age/life),1.3)*opacity;age=max(0.,age);vec2 head=position(age),tail=position(max(0.,age-.03)),p;vec3 color;
if(corner.z>.5){p=head+corner.xy*width;color=vec3(1.,245./255.,204./255.);}else{vec2 d=head-tail;float len=length(d);vec2 n=len>.000001?vec2(-d.y,d.x)/len:vec2(0.);p=mix(tail,head,corner.x)+n*corner.y*width;color=age<life*.3?vec3(1.,241./255.,186./255.):vec3(237./255.,170./255.,73./255.);}
vec2 screen=(matrix*vec3(p,1.)).xy;gl_Position=vec4(screen/resolution*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);tint=vec4(color*alpha,alpha);}`;
const FS=`precision mediump float;varying vec4 tint;void main(){gl_FragColor=tint;}`;
export class GPUParticles{
 constructor(ctx){this.ctx=ctx;const gl=ctx.gl;this.ext=gl.getExtension('ANGLE_instanced_arrays');if(!this.ext)return;
 const compile=(kind,source)=>{const shader=gl.createShader(kind);gl.shaderSource(shader,source);gl.compileShader(shader);if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));return shader;};
 const vs=compile(gl.VERTEX_SHADER,VS),fs=compile(gl.FRAGMENT_SHADER,FS);this.program=gl.createProgram();gl.attachShader(this.program,vs);gl.attachShader(this.program,fs);gl.linkProgram(this.program);gl.deleteShader(vs);gl.deleteShader(fs);if(!gl.getProgramParameter(this.program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(this.program));
 this.attributes=Object.fromEntries(['corner','originVelocity','directionStart','lifeWidth'].map(k=>[k,gl.getAttribLocation(this.program,k)]));this.uniforms=Object.fromEntries(['resolution','matrix','clock','opacity'].map(k=>[k,gl.getUniformLocation(this.program,k)]));
 this.corners=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,this.corners);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([0,-.5,0,1,-.5,0,1,.5,0,0,-.5,0,1,.5,0,0,.5,0,-.5,-.5,1,.5,-.5,1,.5,.5,1,-.5,-.5,1,.5,.5,1,-.5,.5,1]),gl.STATIC_DRAW);
 this.buffer=gl.createBuffer();this.values=new Float32Array(1024*10);this.matrix=new Float32Array(9);
 }
 draw(particles,time,visible){if(!this.ext)return false;const ctx=this.ctx,gl=ctx.gl;if(particles.length*10>this.values.length)this.values=new Float32Array(2**Math.ceil(Math.log2(particles.length*10)));let n=0;
 for(const p of particles){if(!visible(p))continue;const out=this.values;out[n++]=p.x;out[n++]=p.y;out[n++]=p.vx;out[n++]=p.vy;out[n++]=p.directionCos??Math.cos(p.direction);out[n++]=p.directionSin??Math.sin(p.direction);out[n++]=p.vz;out[n++]=p.t;out[n++]=p.life;out[n++]=p.width;}
 if(!n)return true;ctx.flush();gl.useProgram(this.program);gl.bindBuffer(gl.ARRAY_BUFFER,this.corners);const a=this.attributes;gl.enableVertexAttribArray(a.corner);gl.vertexAttribPointer(a.corner,3,gl.FLOAT,false,12,0);this.ext.vertexAttribDivisorANGLE(a.corner,0);
 gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);gl.bufferData(gl.ARRAY_BUFFER,this.values.subarray(0,n),gl.STREAM_DRAW);
 for(const [name,size,offset]of [['originVelocity',4,0],['directionStart',4,16],['lifeWidth',2,32]]){gl.enableVertexAttribArray(a[name]);gl.vertexAttribPointer(a[name],size,gl.FLOAT,false,40,offset);this.ext.vertexAttribDivisorANGLE(a[name],1);}
 const m=ctx.state.m,v=this.matrix;v[0]=m[0];v[1]=m[1];v[2]=0;v[3]=m[2];v[4]=m[3];v[5]=0;v[6]=m[4];v[7]=m[5];v[8]=1;
 gl.uniformMatrix3fv(this.uniforms.matrix,false,v);gl.uniform2f(this.uniforms.resolution,ctx.canvas.width,ctx.canvas.height);gl.uniform1f(this.uniforms.clock,time);gl.uniform1f(this.uniforms.opacity,ctx.state.globalAlpha);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,ctx.state.globalCompositeOperation==='lighter'?gl.ONE:gl.ONE_MINUS_SRC_ALPHA);
 this.ext.drawArraysInstancedANGLE(gl.TRIANGLES,0,12,n/10);ctx.stats.drawCalls++;ctx.stats.quads+=n/5;ctx.stats.instancedParticles=(ctx.stats.instancedParticles||0)+n/10;
 for(const loc of Object.values(a)){this.ext.vertexAttribDivisorANGLE(loc,0);gl.disableVertexAttribArray(loc);}ctx.restoreBindings();return true;
 }
}
