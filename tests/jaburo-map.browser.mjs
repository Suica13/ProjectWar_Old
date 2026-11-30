import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const server=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}});
const [log]=await once(server.stdout,'data'),port=String(log).match(/:(\d+)/)[1];
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1200,height:800}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+port);
 const result=await page.evaluate(async()=>{
  const {JABURO_MAP:map}=await import('/jaburo-map.js');
  const {loadBattleMap}=await import('/battle-map.js');
  const {waterAt}=await import('/water-map.js');
  const {trainingMapPicker}=await import('/training-map-picker.js');
  const canvas=await loadBattleMap(map);canvas.style.cssText='width:100%;height:auto';
  const host=document.createElement('div');document.body.replaceChildren(host);host.append(canvas);
  let selected=false;const picker=trainingMapPicker(host,map,m=>{selected=m.id==='JABURO';});
  const entry=picker.querySelector('[data-map="JABURO"]');await entry.onclick();picker.remove();
  const room=trainingMapPicker(host,map,()=>{},{roomOnly:true}),inRoom=!!room.querySelector('[data-map="JABURO"]');room.remove();
  const i=map.waterTileMask.indexOf('1');
  return {selected,inRoom,hqs:map.obstacles.filter(o=>o.headquarters).length,dryBases:map.bases.every(b=>!waterAt(map,b)),water:waterAt(map,{x:(i%map.columns+.5)*map.tileWidth,y:(Math.floor(i/map.columns)+.5)*map.tileHeight}),chunks:canvas.baked,layers:map.layers.map(l=>[l.name,l.tiles.length])};
 });
 assert.equal(result.selected,true);assert.equal(result.inRoom,false);assert.equal(result.hqs,2);assert.equal(result.dryBases,true);assert.equal(result.water,true);assert.equal(result.chunks,true);assert.ok(result.layers.every(l=>l[1]===150000));assert.deepEqual(errors,[]);
 await page.screenshot({path:'tmp/verification/jaburo-map.png'});console.log('PASS',result);
}finally{await browser.close();server.kill();await once(server,'exit');}
