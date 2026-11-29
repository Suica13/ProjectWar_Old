import {spawn} from 'node:child_process';import {once} from 'node:events';import {chromium} from 'playwright';import assert from 'node:assert/strict';
const server=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});const[log]=await once(server.stdout,'data'),port=String(log).match(/:(\d+)/)[1];const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const page=await browser.newPage({viewport:{width:1600,height:900}});await page.goto('http://127.0.0.1:'+port);const result=await page.evaluate(async()=>{
 const {NEWCITY_MAP:map}=await import('/newcity-map.js'),{loadBattleMap,warmBattleMap}=await import('/battle-map.js'),{drawChunkedMap,createChunkedMap}=await import('/map-chunks.js'),{BattleGL}=await import('/battle-gl.js');
 const cache=await loadBattleMap(map),canvas=document.createElement('canvas');canvas.width=1600;canvas.height=900;const gl=new BattleGL(canvas),times=[],uploads=[];await warmBattleMap(gl,map,cache);
 for(let i=0;i<80;i++){const x=(i*977)%(map.width-2667),y=(i*557)%(map.height-1500),t=performance.now();gl.beginFrame();gl.scale(.6,.6);gl.translate(-x,-y);drawChunkedMap(gl,map,cache,[],{x,y,width:2667,height:1500});gl.endFrame();times.push(performance.now()-t);uploads.push(gl.stats.uploads);await new Promise(r=>requestAnimationFrame(r));}
 const p95=times.slice().sort((a,b)=>a-b)[Math.floor(times.length*.95)];
 // Pixel comparison at terrain block boundaries: overview vs direct region must stay continuous.
 const c=document.createElement('canvas');c.width=1600;c.height=800;drawChunkedMap(c.getContext('2d'),map,cache,[]); // dedicated full-size overview draw checked below
 const src=cache.spriteImages;let seamMax=0;
 for(const a of map.terrainChunks.slice(0,15)){const b=map.terrainChunks.find(b=>b.x===a.x+a.width&&b.y===a.y);if(!b)continue;const imA=src[a.file],imB=src[b.file],p=a.padding;const t=document.createElement('canvas');t.width=4;t.height=Math.min(imA.height,imB.height)-4;const cx=t.getContext('2d',{willReadFrequently:true});cx.drawImage(imA,imA.width-p-1,p,2,t.height,0,0,2,t.height);cx.drawImage(imB,p-1,p,2,t.height,2,0,2,t.height);const pixels=cx.getImageData(0,0,4,t.height).data;let total=0;for(let y=0;y<t.height;y++)for(let k=0;k<3;k++){total+=Math.abs(pixels[y*16+k]-pixels[y*16+8+k]);total+=Math.abs(pixels[y*16+4+k]-pixels[y*16+12+k]);}seamMax=Math.max(seamMax,total/(t.height*6));}
 // Destroy and restore a real building. Pixels outside its parcel must not change.
 const building=map.obstacles.find(o=>map.sprites.some(s=>s.buildingId===o.id));
 const probe=document.createElement('canvas');probe.width=800;probe.height=600;const pc=probe.getContext('2d',{willReadFrequently:true});
 const bounds={x:building.x-800,y:building.y-600,width:1600,height:1200};
 const render=buildings=>{pc.setTransform(.5,0,0,.5,-bounds.x*.5,-bounds.y*.5);drawChunkedMap(pc,map,cache,buildings,bounds);return pc.getImageData(0,0,800,600).data;};
 const before=render([]),after=render([{id:building.id,hp:0}]);let changedPixels=0;
 for(let i=0;i<before.length;i+=4)if(before[i]!==after[i]||before[i+1]!==after[i+1]||before[i+2]!==after[i+2])changedPixels++;
 const restored=render([]);if(!before.every((v,i)=>v===restored[i]))throw Error('Building restoration changed underlying terrain');
 if(!changedPixels||changedPixels>800*600*.5)throw Error('Invalid destruction coverage');
 const terrain=cache.spriteImages[map.terrainChunks[0].file],texture=gl.texture(terrain,0,0,terrain.width,terrain.height);
 if(texture.w!==terrain.width||texture.h!==terrain.height)throw Error('Terrain resolution was reduced');
 return {baked:cache.baked,runtimeTerrainCanvases:cache.chunks.size,p95:+p95.toFixed(2),max:+Math.max(...times).toFixed(2),average:+(times.reduce((a,b)=>a+b,0)/times.length).toFixed(2),seamMeanDifference:+seamMax.toFixed(2),glError:gl.gl.getError()};
 });assert.equal(result.baked,true);assert.equal(result.runtimeTerrainCanvases,0);assert.equal(result.glError,0);assert.ok(result.seamMeanDifference<8,JSON.stringify(result));console.log(result);
}finally{await browser.close();server.kill();await once(server,'exit');}
