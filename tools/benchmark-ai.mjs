import fs from 'node:fs';
import {World} from '../public/simulation.js';
import {NEWCITY_MAP} from '../public/newcity-map.js';
import {ORBITAL_PVP_MAP} from '../public/pvp-maps.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
const results=[];
for(const [name,map,dense] of [['city-travel',NEWCITY_MAP,false],['city-melee',NEWCITY_MAP,true],['orbital-melee',ORBITAL_PVP_MAP,true]]){
 let seed=123;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const w=new World(data,false,map);w.aiSeed=123;w.profileAI={};
 for(let i=0;i<60;i++){const b=map.bases[i%2*3]||map.bases[i%2];const a=w.add('bench'+i,true,dense?map.width/2+(i%10-5)*110:b.x+(i%5)*100,dense?map.height/2+(Math.floor(i/10)-3)*110:b.y+Math.floor(i/5)*75,'RGM_79_G');a.team=i%2;a.hp=1e9;}
 const times=[];for(let i=0;i<900;i++){const t=performance.now();w.step(1/60);times.push(performance.now()-t);}
 times.sort((a,b)=>a-b);results.push({name,mean:times.reduce((a,b)=>a+b)/times.length,p95:times[Math.floor(times.length*.95)],max:times.at(-1),ai:w.profileAI,projectiles:w.projectiles.length});
}
fs.mkdirSync('tmp/performance',{recursive:true});fs.writeFileSync('tmp/performance/ai-'+(process.argv[2]||'current')+'.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
