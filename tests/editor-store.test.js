import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import os from 'node:os';
import {editorStore,handleEditorRequest} from '../tools/editor-store.mjs';import http from 'node:http';import {once} from 'node:events';
test('local editor overwrites source and runtime, rejects stale edits and unauthorized requests',async()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'projectwar-editor-'));
 let server;try{
 fs.cpSync('data/armaments',path.join(root,'data/armaments'),{recursive:true});fs.mkdirSync(path.join(root,'public/assets'),{recursive:true});fs.copyFileSync('public/assets/rgm79.json',path.join(root,'public/assets/rgm79.json'));
 const store=editorStore(root),data=store.data(),unit=structuredClone(data.armory.units.RGM_79);unit.attributes.stats.hp=43210;
 server=http.createServer((req,res)=>handleEditorRequest(store,req,res));server.listen(0,'127.0.0.1');await once(server,'listening');const url='http://127.0.0.1:'+server.address().port;
 const body={token:data.saveToken,revision:data.revision,patch:{units:{RGM_79:unit}}},post=(value,origin=url)=>fetch(url,{method:'POST',headers:{'Content-Type':'application/json',origin},body:JSON.stringify(value)});
 assert.equal((await post(body,'https://other.example')).status,403);assert.equal((await post({...body,token:'bad'})).status,403);
 const response=await post(body);assert.equal(response.status,200);const result=await response.json();assert.notEqual(result.revision,data.revision);
 assert.equal(JSON.parse(fs.readFileSync(path.join(root,'data/armaments/units/RGM_79.json'))).attributes.stats.hp,43210);
 assert.equal(JSON.parse(fs.readFileSync(path.join(root,'public/assets/rgm79.json'))).unit.stats.hp,43210);
 assert.equal((await post(body)).status,409);
 unit.attributes.stats.hp=44000;body.revision=result.revision;assert.equal((await post(body)).status,200);
 assert.equal(store.data().armory.units.RGM_79.attributes.stats.hp,44000);
 }finally{if(server)await new Promise(resolve=>server.close(resolve));fs.rmSync(root,{recursive:true,force:true});}
});
