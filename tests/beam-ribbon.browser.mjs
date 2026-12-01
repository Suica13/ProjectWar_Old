import {spawn} from 'node:child_process';import {once} from 'node:events';import {chromium} from 'playwright';import fs from 'node:fs';
const server=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'},stdio:['ignore','pipe','pipe']});let browser;
try{
 const [line]=await once(server.stdout,'data'),url=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)[0];
 browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});const page=await browser.newPage({viewport:{width:1200,height:400}});
 await page.goto(url+'/');await page.evaluate(async()=>{
  const {drawBeamRibbon}=await import('/melee-trails.js');document.body.innerHTML='<canvas width="1200" height="400"></canvas>';const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');ctx.fillStyle='#071019';ctx.fillRect(0,0,1200,400);
  for(const [column,count]of [[0,5],[1,11],[2,11]]){
   const points=[];for(let i=0;i<count;i++){const t=i/(count-1),angle=-2.6+t*1.75,origin={x:200+column*400,y:230};points.push({t:t*.15,ends:[{x:origin.x+Math.cos(angle)*170,y:origin.y+Math.sin(angle)*170},{x:origin.x+Math.cos(angle)*65,y:origin.y+Math.sin(angle)*65}]});}
   drawBeamRibbon(ctx,points,['rgb(255,125,200)','rgb(255,220,85)','rgb(100,255,170)'][column],.15);ctx.fillStyle='#c4d9e0';ctx.font='18px sans-serif';ctx.fillText(['Pink / 30 FPS','Yellow / 60 FPS','Green / 60 FPS'][column],110+column*400,335);
  }
 });fs.mkdirSync('tmp/verification',{recursive:true});await page.locator('canvas').screenshot({path:'tmp/verification/continuous-beam-ribbon.png'});
 console.log('Continuous ribbon preview rendered at 30 and 60 FPS sample densities');
}finally{await browser?.close();server.kill();}
