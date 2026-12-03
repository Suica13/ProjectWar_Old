import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {performance} from 'node:perf_hooks';
const dir='tmp/performance/projectile-profile-public';fs.mkdirSync(dir,{recursive:true});for(const f of fs.readdirSync('public'))if(f.endsWith('.js'))fs.copyFileSync('public/'+f,dir+'/'+f);
let source=fs.readFileSync('public/simulation.js','utf8').replaceAll('\r\n','\n');source=source.replace('    const interceptableMissiles=', '    const profileStart=performance.now();this.interceptChecks=0;this.interceptBlocks=0;\n    const interceptableMissiles=');source=source.replace('      for(const {missile,t} of candidates) {','      for(const {missile,t} of candidates) {this.interceptChecks++;');source=source.replace('        const blocked=this.actorGrid.query','        this.interceptBlocks++;const blocked=this.actorGrid.query');source=source.replace('    for (const p of this.projectiles) {\n      if(p.life<=0)continue;', '    this.interceptMs=performance.now()-profileStart;\n    for (const p of this.projectiles) {\n      if(p.life<=0)continue;');fs.writeFileSync(dir+'/simulation.js',source);
const {World}=await import(pathToFileURL(path.resolve(dir,'simulation.js'))),data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
const rows=[];for(const gun of [2,3,1])for(const missiles of [0,10,50,100]){
 const w=new World(data,false),a=w.add('gun',false,1000,1600),b=w.add('missiles',false,1600,1600,'RGM_79_G');a.team=0;b.team=1;a.angle=0;b.angle=Math.PI;a.hp=b.hp=1e9;w.finishMatch=()=>{};
 for(let n=0;n<48;n++){const c=w.add('actor'+n,false,800+n%8*150,1000+Math.floor(n/8)*150);c.team=n%2;c.hp=1e9;}
 w.emit(a,gun);const bullet={...w.projectiles.at(-1)};w.emit(b,6);const missile={...w.projectiles.at(-1)};if(!(missile.hp>0))throw Error('Expected real missile durability');const samples=[];
 for(let tick=0;tick<300;tick++){
  w.projectiles=Array.from({length:200+missiles},(_,i)=>({...(i<200?bullet:missile),id:10000+i,x:1200+(i%10)*20+(i<200?0:15),y:1300+Math.floor(i%200/10)*22,angle:i<200?0:Math.PI,speed:i<200?1600:700,life:1,t:w.time,initialElevation:0,elevation:1}));
  const t=performance.now();w.step(1/60);if(tick>=60)samples.push({total:performance.now()-t,intercept:w.interceptMs,candidates:w.interceptChecks,blockers:w.interceptBlocks});
 }
 if(samples.some(s=>!Number.isFinite(s.intercept)))throw Error('Interception instrumentation did not match source');
 const avg=k=>samples.reduce((a,b)=>a+b[k],0)/samples.length;rows.push({gun:data.weapons[gun].id,bullets:200,missiles,totalMs:avg('total'),interceptMs:avg('intercept'),candidates:avg('candidates'),blockers:avg('blockers')});
}
fs.writeFileSync('tmp/performance/projectile-logic.json',JSON.stringify(rows,null,2));console.table(rows);
