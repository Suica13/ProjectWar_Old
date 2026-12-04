import fs from 'node:fs';
import path from 'node:path';
import {PNG} from 'pngjs';

// Preserve a transparent texel around each frame so filtered edges and fractional
// transforms keep their original sampling. Unknown layouts use the full sprite.
export function trimmedFrames(image,frames) {
 const {width,height,data}=image;
 if(!Number.isInteger(frames)||frames<1||width%frames)return null;
 const w=width/frames,result=[];
 let changed=false;
 for(let frame=0;frame<frames;frame++){
  let left=w,top=height,right=0,bottom=0;
  for(let y=0;y<height;y++)for(let x=0;x<w;x++){
   if(!data[4*(y*width+frame*w+x)+3])continue;
   left=Math.min(left,x);right=Math.max(right,x+1);
   top=Math.min(top,y);bottom=Math.max(bottom,y+1);
  }
  if(right===0){result.push(0,0,0,0);changed=true;continue;}
  left=Math.max(0,left-1);top=Math.max(0,top-1);right=Math.min(w,right+1);bottom=Math.min(height,bottom+1);
  changed||=left!==0||top!==0||right!==w||bottom!==height;
  result.push(left,top,right-left,bottom-top);
 }
 return changed?result:null;
}

export function attachSpriteBounds(data,assetRoot){
 const layouts=new Map();
 for(const model of [data,...Object.values(data.roster||{})]){
  const unit=model.unit;
  const textures={...unit.materials.textures,...Object.assign({},...(unit.abilities||[]).map(a=>a.form?.textures))};
  for(const layer of unit.layers){
   const file=textures[layer.texture];
   if(!file||!file.toLowerCase().endsWith('.png'))continue;
   const name=file.startsWith('@/')?file.slice(2):'units/'+unit.id+'/'+file;
   let counts=layouts.get(name);
   if(!counts){counts=new Set();layouts.set(name,counts);}
   counts.add(layer.frames||1);
  }
 }
 const bounds={};
 for(const [name,counts] of layouts){
  const image=PNG.sync.read(fs.readFileSync(path.join(assetRoot,name)));
  for(const count of counts){
   const values=trimmedFrames(image,count);
   if(!values)continue;
   const entry=bounds[name]??={width:image.width,height:image.height,frames:{}};
   entry.frames[count]=values;
  }
 }
 data.spriteBounds=bounds;
 return data;
}
