import assert from 'node:assert/strict';
import {once} from 'node:events';
import {WebSocket} from 'ws';
import {chromium} from 'playwright';
import {identify} from './browser-helpers.mjs';
process.env.PORT='0';process.env.HOST='127.0.0.1';
const {server}=await import('../server.js');
if(!server.listening)await once(server,'listening');
const endpoint=`ws://127.0.0.1:${server.address().port}/ws`;
const sockets=[];
async function peer(url=endpoint){
 const ws=new WebSocket(url);sockets.push(ws);ws.messages=[];ws.on('message',b=>ws.messages.push(JSON.parse(b)));
 await once(ws,'open');return ws;
}
async function wait(ws,type,predicate=()=>true){
 const end=Date.now()+5000;
 while(Date.now()<end){const index=ws.messages.findIndex(m=>m.type===type&&predicate(m));if(index>=0)return ws.messages.splice(index,1)[0];await new Promise(r=>setTimeout(r,20));}
 throw Error('Timed out '+type);
}
const send=(ws,m)=>ws.send(JSON.stringify(m));
let browser;
try{
 const a=await peer(),welcome=await wait(a,'welcome');
 send(a,{type:'join',room:'resume-test',create:true,name:'Pilot'});await wait(a,'room');
 send(a,{type:'start'});await wait(a,'started');
 send(a,{type:'deploy',loadout:{unit:'RGM_79',kit:'beam_spray'}});assert.ok((await wait(a,'deployment')).ok);
 const initial=await wait(a,'state',s=>s.actors.some(x=>x.id===welcome.id&&!x.awaitingSortie));
 a.terminate();await once(a,'close');
 const b=await peer(endpoint+'?resume='+welcome.token),resumed=await wait(b,'welcome');
 assert.equal(resumed.id,welcome.id);assert.ok(resumed.resumed);
 assert.equal((await wait(b,'room')).host,welcome.id);
 const restored=(await wait(b,'state')).actors.find(x=>x.id===welcome.id),before=initial.actors.find(x=>x.id===welcome.id);
 for(const key of ['hp','unitId','kit','team','en','awaitingSortie'])assert.equal(restored[key],before[key],key);
 assert.equal((await wait(b,'resumed')).playing,true);
 const bad=await peer(endpoint+'?resume=invalid');await wait(bad,'resume_failed');
 send(b,{type:'leave'});
 send(b,{type:'join',create:true,room:'second-room',name:'Pilot'});await wait(b,'room',m=>m.name==='second-room');
 b.terminate();await once(b,'close');
 const c=await peer(endpoint+'?resume='+welcome.token);assert.equal((await wait(c,'welcome')).id,welcome.id);
 assert.equal((await wait(c,'room')).name,'second-room');assert.equal((await wait(c,'resumed')).playing,false);
 send(c,{type:'leave'});c.close();
 browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
 const page=await browser.newPage({viewport:{width:1920,height:1080}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(()=>{const Native=WebSocket;window.WebSocket=class extends Native{constructor(...args){super(...args);window.testSocket=this;}}});
 await page.goto('file:///F:/ProjectWar/client.html');await identify(page);
 await page.evaluate(url=>{document.querySelector('#serverAddress').value=url;document.querySelector('#launch').click()},endpoint);
 await page.waitForFunction(()=>testSocket?.readyState===1&&ProjectWar.playerId);
 await page.evaluate(()=>testSocket.send(JSON.stringify({type:'join',create:true,room:'browser-resume',name:'Browser'})));
 await page.waitForFunction(()=>document.querySelector('#roomPanel').hidden===false);
 const id=await page.evaluate(()=>ProjectWar.playerId);
 await page.evaluate(()=>testSocket.close());
 await page.waitForSelector('#reconnectPanel:not([hidden])');
 await page.waitForSelector('#reconnectPanel[hidden]',{state:'attached'});
 assert.equal(await page.evaluate(()=>ProjectWar.playerId),id);
 await page.click('#sortie');
 await page.click('#sortieCards [data-unit="MS_06F"]');
 await page.waitForFunction(()=>ProjectWar.state?.actors.some(a=>a.id===ProjectWar.playerId&&a.unitId==='MS_06F'&&!a.awaitingSortie));
 await page.evaluate(()=>testSocket.close());
 await page.waitForSelector('#reconnectPanel:not([hidden])');
 await page.waitForSelector('#reconnectPanel[hidden]',{state:'attached'});
 assert.equal(await page.evaluate(()=>ProjectWar.playerId),id);
 assert.ok(await page.locator('#start').isHidden());
 await page.waitForFunction(()=>ProjectWar.state?.match.phase!=='selection');
 await page.locator('#confirmDeployment').waitFor({state:'hidden'});
 await page.waitForFunction(()=>ProjectWar.state?.actors.some(a=>a.id===ProjectWar.playerId&&a.unitId==='MS_06F'&&!a.awaitingSortie));
 await page.evaluate(()=>testSocket.close());await page.waitForSelector('#reconnectPanel:not([hidden])');
 await page.click('#reconnectPanel button');await page.waitForTimeout(1200);
 assert.ok(await page.locator('#start').isVisible());assert.ok(await page.locator('#reconnectPanel').isHidden());
 assert.deepEqual(errors,[]);
 console.log('PASS secure session resume, actor/host preservation, room and battle auto reconnect, cancel reconnect');
}finally{await browser?.close();for(const ws of sockets)ws.terminate();server.close();}
