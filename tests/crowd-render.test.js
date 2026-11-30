import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {World} from '../public/simulation.js';import {botInput} from '../public/ai.js';import {unitData} from '../public/catalog.js';import {actorRenderRate,renderInterest,renderRate} from '../public/render-interest.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('nearby allied ranged bots steer apart while engaging the same enemy',()=>{
 const w=new World(data,false),a=w.add('left',true,1000,980),b=w.add('right',true,1000,1020),enemy=w.add('target',false,1700,1000);a.team=b.team=0;enemy.team=1;
 for(const bot of [a,b]){botInput(w,bot,unitData(data,bot));Object.assign(bot.aiStyle,{phase:0,side:1,range:.8,personality:'ranged'});bot.aiSeparationAt=0;}
 const ai=botInput(w,a,unitData(data,a)),bi=botInput(w,b,unitData(data,b));assert.ok(ai.y<0);assert.ok(bi.y>0);assert.equal(a.aiTarget,enemy.id);assert.equal(b.aiTarget,enemy.id);
});
test('edge LOD protects self, nearby combat, lock targets and entry while keeping original actor states untouched',()=>{
 const bounds={x:0,y:0,width:2000,height:1000},viewer={id:'self',x:1000,y:500},a={id:'edge',hp:100,x:1950,y:500,lastShot:{}};
 assert.equal(actorRenderRate(a,viewer,bounds,10,60),12);assert.equal(actorRenderRate({...a,x:1700},viewer,bounds,10,60),20);
 for(const change of [{id:'self'},{stun:'daze'},{entryActive:true}])assert.equal(actorRenderRate({...a,...change},viewer,bounds,10,60),0);
 for(const change of [{attack:{}},{lastShot:{1:9.9}}]){assert.equal(actorRenderRate({...a,...change},viewer,bounds,10,60),12);assert.equal(actorRenderRate({...a,x:1700,...change},viewer,bounds,10,60),0);}
 assert.equal(actorRenderRate(a,{...viewer,lock:a.id},bounds,10,60),0);
 const actors=Array.from({length:16},(_,i)=>({...a,id:'a'+i})),before=JSON.stringify(actors),shown=renderInterest(actors,viewer,bounds,10);
 assert.equal(shown[0],actors[0]);assert.equal(renderRate(shown[0]),12);assert.equal(JSON.stringify(actors),before);
 const airborne={...a,x:1000,y:1700,elevation:900};assert.equal(renderInterest([airborne],viewer,bounds,10).length,1);
 assert.equal(renderInterest([{...a,x:10000}],viewer,bounds,10).length,0);
});
