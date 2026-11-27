import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {drawSpawnProtection} from '../public/effects.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('native protection decal follows airborne unit, loops, and ends immediately on fire or death',()=>{
 const calls=[];const ctx={globalAlpha:1,save(){},restore(){},translate(...v){calls.push(['position',...v])},rotate(){},scale(){},drawImage(...v){calls.push(['image',...v.slice(1)])}};
 const images={'effects/textures/Protect_1.png':{width:800,height:80}};
 const actor={x:100,y:200,entryOffsetX:20,entryOffsetY:30,elevation:100,hp:100,spawnProtectedUntil:5,deployedAt:0};
 assert.equal(drawSpawnProtection(ctx,data,images,actor,.5),true);
 assert.deepEqual(calls[0],['position',120,130]);
 assert.equal(calls[1][1],240);
 calls.length=0;drawSpawnProtection(ctx,data,images,actor,.5+10/7.5);assert.equal(calls[1][1],240);
 assert.equal(drawSpawnProtection(ctx,data,images,{...actor,spawnProtectedUntil:0},.5),false);
 assert.equal(drawSpawnProtection(ctx,data,images,{...actor,hp:0},.5),false);
 assert.equal(drawSpawnProtection(ctx,data,images,actor,5),false);
});
