import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {World} from '../public/simulation.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
test('shieldless guard applies final 25 percent damage and DP reduction',()=>{
 const model=structuredClone(data);model.roster={};model.weaponLoadouts={};model.kitMelee={};model.unit.balanceSource='ProjectGreed';
 const w=new World(model,false),a=w.add('a'),b=w.add('b'),c=w.add('c');for(const v of [a,b,c]){v.kit=null;v.invincible=0;v.shield=0;v.dpProtection=0;}b.team=c.team=1;b.guarding=false;c.guarding=true;
 const hit={...model.weapons[1],damageComponents:{shell:1000},nativePayload:{DpDamage:100}};
 const hp=b.hp;w.damage(b,a,hit,0);w.damage(c,a,hit,0);assert.ok(Math.abs((hp-c.hp)-(hp-b.hp)*.75)<=1);assert.equal(c.dp,b.dp*.75);assert.ok(b.dp>0);
 b.input={...b.input,slot:b.slot,guard:true,x:0,y:0,angle:0};w.step(1/60);assert.equal(b.guarding,true);
});
