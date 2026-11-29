import {spawn} from 'node:child_process';import {once} from 'node:events';import {chromium} from 'playwright';import assert from 'node:assert/strict';
const server=spawn(process.execPath,['client.js'],{env:{...process.env,PORT:'0'}}),[log]=await once(server.stdout,'data'),port=String(log).match(/:(\d+)/)[1];
const browser=await chromium.launch({executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try{const page=await browser.newPage();await page.goto('http://127.0.0.1:'+port);const result=await page.evaluate(async()=>{
 const {loadBattleMap}=await import('/battle-map.js'),{NEWCITY_MAP}=await import('/newcity-map.js'),{ORBITAL_PVP_MAP}=await import('/pvp-maps.js');
 const data=await(await fetch('/assets/rgm79.json')).json(),rows=[];
 for(const source of [data.battleMap,NEWCITY_MAP,ORBITAL_PVP_MAP]){
  const map=structuredClone(source),files=map.tilesets.map(t=>t.file),cache=await loadBattleMap(map);
  if(JSON.stringify(files)!==JSON.stringify(map.tilesets.map(t=>t.file)))throw Error('Tilesets replaced');
  if(map.sprites.some(s=>s.file.includes('/pixel/')))throw Error('Pixel replacement survived');
  const hq=cache.spriteImages['maps/pvp/hq.png'];if(!(hq instanceof HTMLImageElement)||hq.width<=32)throw Error('HQ texture lost');
  for(const image of Object.values(cache.spriteImages))if(!(image instanceof HTMLImageElement))throw Error('Runtime texture downsample');
  rows.push({id:map.id,hqWidth:hq.width,tilesets:files});
 }return rows;
});assert.equal(result.length,3);console.log('PASS original city tilesets, full-resolution images and HQ',JSON.stringify(result));}finally{await browser.close();server.kill();await once(server,'exit');}
