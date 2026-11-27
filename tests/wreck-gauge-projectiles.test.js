import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {World,weaponTuning} from '../public/simulation.js';import {unitData} from '../public/catalog.js';
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
const tick=(w,t)=>{for(let i=0;i<Math.ceil(t*60);i++)w.step(1/60)};
test('wreck retains collider and hitbox, explodes at minus 25 percent and scores once',()=>{
 const w=new World(data,false),a=w.add('a',false,1000,1000),b=w.add('b',false,1300,1000);a.team=0;b.team=1;b.hp=1;
 const gun={...data.weapons[1],damageComponents:{beam:100},nativePayload:{DpDamage:0}};
 w.damage(b,a,gun,0);assert.ok(b.hp<=0);assert.ok(w.hittable(b));assert.equal(b.exploded,false);assert.equal(a.kills,1);
 a.x=b.x-50;a.y=b.y;tick(w,1/60);assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=63.9);
 const before=b.hp; a.x=b.x-150;a.angle=0;w.emit(a,1);tick(w,.12);assert.ok(b.hp<before);assert.equal(a.kills,1);
 const score=a.score,gauge=w.match.gauge[1];w.damage(b,a,{...gun,damageComponents:{beam:1e9}},0);assert.equal(b.hp,-unitData(data,b).unit.stats.hp*.25);assert.equal(b.exploded,true);assert.equal(w.hittable(b),false);assert.equal(w.events.filter(e=>e.type==='destroy').length,1);
 w.damage(b,a,gun,0);assert.equal(a.score,score);assert.equal(w.match.gauge[1],gauge);assert.equal(a.kills,1);
});
test('untouched wreck follows normal explosion deadline and broadcasts state',()=>{
 const w=new World(data,false),a=w.add('a');a.hp=1;w.damage(a,null,{...data.weapons[1],damageComponents:{beam:100}},0);tick(w,data.presentation.deathDelay-.1);assert.equal(a.exploded,false);tick(w,.2);assert.equal(a.exploded,true);assert.equal(w.snapshot().actors[0].exploded,true);assert.ok(w.events.some(e=>e.type==='destroy'&&e.immediate));
});
test('projectile lifetime increases except chest spread, full charge speed increases',()=>{
 for(const id of ['RGM_79','MS_09','RX_77_2']){const w=new World(data,false),a=w.add('a',false,1000,1000,id),d=unitData(data,a);for(let slot=1;slot<d.weapons.length;slot++){const weapon=d.weapons[slot];a.attack={chargeMultiplier:weapon.chargeSeconds?1.5:1};w.emit(a,slot);const p=w.projectiles.at(-1),t=weaponTuning(d,slot);assert.equal(p.life,(t.lifetime??t.range/t.speed)*(weapon.id==='ZN_MS_09_ChestBeam'?1:1.25)*(weapon.category==='cannon'?1.25:1));assert.equal(p.speed,t.speed*(weapon.chargeSeconds?1.25:1));}}
});
test('team strength scales to participants including AI and stays fixed after match begins',()=>{
 const w=new World(data,false);for(let i=0;i<30;i++){const a=w.add(String(i),i>1,500+i*100,1000);a.team=i%2;}w.beginIntro();assert.deepEqual(w.match.gauge,[30000,30000]);assert.deepEqual(w.match.maxGauge,[30000,30000]);w.actors.delete('0');assert.deepEqual(w.match.maxGauge,[30000,30000]);
});
