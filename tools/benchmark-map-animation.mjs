// Pass the baseline checkout's public directory. The same release data and queries
// are used for both implementations; the timing excludes loading and parity checks.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {releaseCatalog} from '../public/editor-model.js';
import {NEWCITY_MAP} from '../public/newcity-map.js';
import {mapCandidates} from '../public/spatial-grid.js';
import {sample} from '../public/skeleton.js';

const referenceDir=process.argv[2];
if(!referenceDir)throw Error('Pass the baseline public directory');
const reference=name=>import(pathToFileURL(path.resolve(referenceDir,name)));
const {mapCandidates:oldGrid}=await reference('spatial-grid.js');
const {sample:oldSample}=await reference('skeleton.js');
const data=releaseCatalog(JSON.parse(fs.readFileSync('public/assets/rgm79.json','utf8')));
const models=[data,...Object.values(data.roster)];
const clips=models.flatMap(model=>Object.values(model.animations)).filter(clip=>clip.curves);
let poses=0;
for(const clip of clips)for(let i=-1;i<=16;i++){
 const time=clip.duration*i/15;
 assert.deepEqual(sample(clip,time),oldSample(clip,time));
 poses++;
}
const boxes=[];
let seed=11;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
for(let i=0;i<180;i++){
 const x=random()*NEWCITY_MAP.width,y=random()*NEWCITY_MAP.height,r=i%23===0?1000:32;
 const box=[x-r,y-r,x+r,y+r,i%5!==0];
 assert.deepEqual(mapCandidates(NEWCITY_MAP,...box),oldGrid(NEWCITY_MAP,...box));
 boxes.push(box);
}
function measure(label,baseline,candidate,run,pairs){
 const results=[];
 for(let i=0;i<pairs;i++){
  const order=i%2?[candidate,baseline]:[baseline,candidate];
  for(const fn of order){
   const start=performance.now(),checksum=run(fn);
   results.push({variant:fn===baseline?'baseline':'candidate',ms:performance.now()-start,checksum});
  }
 }
 assert.ok(results.every(row=>row.checksum===results[0].checksum));
 return {label,results};
}
function measureClips(label,group){
 return measure(label,oldSample,sample,fn=>{
  let checksum=0;
  for(let i=0;i<90000;i++){
   const clip=group[i%group.length];
   checksum+=fn(clip,(i%57)*clip.duration/57).Body?.dir||0;
  }
  return checksum;
 },2);
}
const grid=measure('108000 obstacle queries',oldGrid,mapCandidates,fn=>{
 let total=0;
 for(let i=0;i<600;i++)for(const box of boxes)total+=fn(NEWCITY_MAP,...box).length;
 return total;
},6);
console.log(JSON.stringify({poses,clips:clips.length,grid,idle:measureClips('90000 idle poses',models.map(m=>m.animations.Common_Idle)),mixed:measureClips('90000 mixed poses',clips)},null,2));
