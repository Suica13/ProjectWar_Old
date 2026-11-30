import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {sample} from '../public/skeleton.js';
function reference(points,time){if(time<=points[0][0])return points[0][1];for(let j=0;j<points.length-1;j++){const p=points[j],q=points[j+1],[s,a]=p,[e,b]=q;if(time<s||time>e)continue;if(p.length>=4&&(p[3]===null||q[2]===null))return a;const u=(time-s)/(e-s);return p.length>=4&&q.length>=4?(2*u**3-3*u*u+1)*a+(u**3-2*u*u+u)*(e-s)*p[3]+(-2*u**3+3*u*u)*b+(u**3-u*u)*(e-s)*q[2]:a+(b-a)*u;}return points.at(-1)[1];}
test('compiled curves preserve original interpolation at keys and between keys across all units',()=>{
 const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));let checked=0;
 for(const model of [data,...Object.values(data.roster)])for(const animation of Object.values(model.animations))for(const [bone,fields]of Object.entries(animation.curves||{}))for(const [field,points]of Object.entries(fields)){
  const times=[-.1,...points.map(p=>p[0]),...points.slice(1).map((p,i)=>(p[0]+points[i][0])/2),points.at(-1)[0]+.1];
  const clip={curves:{[bone]:{[field]:points}}};for(const t of times){const a=sample(clip,t)[bone][field],b=reference(points,t);assert.ok(Math.abs(a-b)<1e-7||Object.is(a,b),`${model.unit.id} ${bone} ${field} @ ${t}: ${a} != ${b}`);checked++;}
 }assert.ok(checked>10000);
});
