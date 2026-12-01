// Cache the colored blade bounds once per sprite frame; handles never emit trails.
const blades=new WeakMap();
export function bladePixels(pixels,width,height,colored=true){
 let minX=width,minY=height,maxX=-1,maxY=-1,r=0,g=0,b=0,n=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const i=(y*width+x)*4,R=pixels[i],G=pixels[i+1],B=pixels[i+2];
  if(pixels[i+3]<100||colored&&(Math.max(R,G,B)<145||Math.max(R,G,B)-Math.min(R,G,B)<35))continue;
  minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);r+=R;g+=G;b+=B;n++;
 }
 if(n<3)return null;
 const vertical=maxY-minY>=maxX-minX,cx=(minX+maxX)/2-width/2,cy=(minY+maxY)/2-height/2;
 return {ends:vertical?[[cx,minY-height/2],[cx,maxY-height/2]]:[[minX-width/2,cy],[maxX-width/2,cy]],color:`rgb(${Math.round(r/n)},${Math.round(g/n)},${Math.round(b/n)})`};
}
export function blade(image,layer,colored=true){
 let frames=blades.get(image);if(!frames){frames=new Map();blades.set(image,frames);}
 const key=(layer.frames||1)+':'+(layer.frame||0)+':'+colored;if(frames.has(key))return frames.get(key);
 const c=document.createElement('canvas');c.width=image.width/(layer.frames||1);c.height=image.height;
 const ctx=c.getContext('2d',{willReadFrequently:true});ctx.drawImage(image,(layer.frame||0)*c.width,0,c.width,c.height,0,0,c.width,c.height);
 const pixels=ctx.getImageData(0,0,c.width,c.height),result=bladePixels(pixels.data,c.width,c.height,colored);
 if(result&&colored){
  for(let i=0;i<pixels.data.length;i+=4){const p=pixels.data,R=p[i],G=p[i+1],B=p[i+2];if(Math.max(R,G,B)<145||Math.max(R,G,B)-Math.min(R,G,B)<35)p[i+3]=0;}
  ctx.putImageData(pixels,0,0);const glow=document.createElement('canvas');glow.width=c.width+8;glow.height=c.height+8;const g=glow.getContext('2d');g.filter='blur(1.25px)';g.drawImage(c,4,4);result.glow=glow;result.core=c;
 }
 frames.set(key,result);return result;
}

export const beamMelee=w=>!!w?.combos?.length&&!w.actionWeapon&&(w.damageComponents?.meleeBeam>0||w.damageComponents?.beam>0);
export function meleeLayer(layer,w){
 if(!w?.combos?.length||w.actionWeapon||w.projectile?.tether||!/Weapon|Arm/.test(layer.bone))return false;
 const held=layer.visibleWhen?.heldWeapon;
 if(held)return (Array.isArray(held)?held:[held]).includes(w.id);
 return /Weapon/.test(layer.bone)||/^Common_Cqb/.test(w.id)&&/^(?:(Left|Right)Arm|Arm[LR])$/.test(layer.name);
}
export function glowPulse(time,phase=0){return .62+.18*Math.sin(time*13+phase)+.09*Math.sin(time*23+phase*.7);}
export function drawBladeGlow(ctx,image,layer,time,surface=false){
 const spec=blade(image,layer,true);if(!spec?.glow)return;
 const phase=layer.bone?.startsWith('Left')?2.7:0,g=spec.glow;
 ctx.save();
 if(!surface){
  ctx.globalAlpha*=glowPulse(time,phase);const expand=1.12+.08*Math.sin(time*17+phase);
  ctx.drawImage(g,-g.width*expand/2+Math.sin(time*23+phase)*.5,-g.height/2,g.width*expand,g.height);
 }else{
  // The old halo was hidden behind the opaque blade. Animate only its colored
  // energy pixels above the sprite, leaving the handle and white core intact.
  const core=spec.core,vertical=Math.abs(spec.ends[1][1]-spec.ends[0][1])>=Math.abs(spec.ends[1][0]-spec.ends[0][0]);
  ctx.globalAlpha*=.38+.14*Math.sin(time*19+phase);
  const length=vertical?core.height:core.width,step=Math.ceil(length/6);
  for(let i=0;i<length;i+=step){const size=Math.min(step,length-i),offset=Math.sin(time*25-i*.55+phase)*.8;
   if(vertical)ctx.drawImage(core,0,i,core.width,size,-core.width/2+offset,i-core.height/2,core.width,size);
   else ctx.drawImage(core,i,0,size,core.height,i-core.width/2,-core.height/2+offset,size,core.height);
  }
 }
 ctx.restore();
}

// A double-ended saber is held between its blades, not at a blade tip.
export const centerGrip=(weapon,layer)=>/TwinBeamSword/.test(weapon?.id||'')||/TwinBeamSword/.test(layer?.texture||'');
export function meleeGrip(weapon,layer,ends){
 if(!ends)return null;
 return centerGrip(weapon,layer)?[(ends[0][0]+ends[1][0])/2,(ends[0][1]+ends[1][1])/2]:ends[1];
}
