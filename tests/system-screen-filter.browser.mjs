import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const server=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});
const [log]=await once(server.stdout,'data'),port=String(log).match(/:(\d+)/)[1];
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{
 const page=await browser.newPage();await page.goto('http://127.0.0.1:'+port+'/config.json');
 const results=await page.evaluate(async()=>{
  const {AbilityPresentation}=await import('/ability-presentation.js'),{SYSTEM_FILTER_FRAMES}=await import('/system-screen-filter.js');
  const images={};await Promise.all(SYSTEM_FILTER_FRAMES.map(async f=>{const i=new Image();i.src='/assets/'+f;await i.decode();images[f]=i;}));
  const host=document.createElement('div');document.body.append(host);const p=new AbilityPresentation(host),results=[];
  for(const [width,height]of [[1920,1080],[1080,1920],[2560,1080],[844,390]]){
   host.style.cssText=`position:fixed;left:0;top:0;width:${width}px;height:${height}px`;
   for(const systemId of ['EXAM','HADES']){
    const data={unit:{abilities:[{id:systemId,type:'overdrive',name:systemId}]},effects:{}};
    const actor={id:'test',hp:100,systemId,systemStartedAt:0,systemUntil:60};
    p.draw(data,images,actor,2,true);
    const read=()=>p.ctx.getImageData(0,0,width,height).data;
    const before=read(),center=before[(Math.floor(height/2)*width+Math.floor(width/2))*4+3];
    let top=0,bottom=0;for(let x=0;x<width;x++){top+=before[x*4+3];bottom+=before[((height-1)*width+x)*4+3];}
    p.draw(data,images,actor,2.1,true);const after=read();let changed=0;for(let i=0;i<before.length;i+=4)if(before[i+3]!==after[i+3]||before[i]!==after[i])changed++;
    let clears=0;const clear=p.ctx.clearRect.bind(p.ctx);p.ctx.clearRect=(...args)=>{clears++;clear(...args);};p.draw(data,images,actor,2.11,true);p.ctx.clearRect=clear;
    p.draw(data,images,{...actor,systemId:null},3,true);
    results.push({width,height,systemId,center,top,bottom,changed,clears,hidden:p.canvas.hidden});
   }
  }return results;
 });
 for(const r of results){assert.equal(r.center,0,JSON.stringify(r));assert.ok(r.top>0&&r.bottom>0);assert.ok(r.changed>0);assert.equal(r.clears,0);assert.ok(r.hidden);}
 console.log('PASS EXAM/HADES animated borders, transparent center, aspect ratios, frame reuse and cleanup',results);
}finally{await browser.close();server.kill();await once(server,'exit');}
