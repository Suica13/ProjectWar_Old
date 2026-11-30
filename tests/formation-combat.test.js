import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {World} from "../public/simulation.js";
import {normalizeFormation,formationLoadouts,unitData} from "../public/catalog.js";
import {drawEffect} from "../public/effects.js";
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
const tick=(w,n)=>{for(let i=0;i<n;i++)w.step(1/60)};
test('four-unit roster is preserved over deployment and rejects unselected units or changed kits',()=>{
 assert.equal(normalizeFormation(['MS_09','MS_09','invalid']).length,4);
 const profile={unit:'RGM_79',kit:'beam_spray',formation:['RGM_79','MS_06F','RX_78_1','MS_14A'],loadouts:{RX_78_1:'beam_rifle'}};
 const roster=formationLoadouts(data,profile);assert.equal(roster[2].kit,'beam_rifle');
 const w=new World(data,false,data.battleMap),a=w.add('a');w.equip(a,profile);w.awaitDeployment(a);
 assert.equal(w.deploy(a.id,{unit:'MS_09'}),false);
 assert.equal(w.deploy(a.id,{unit:'RX_78_1',kit:'bazooka'}),false);
 assert.equal(w.deploy(a.id,{unit:'RX_78_1',kit:'beam_rifle'}),true);
 assert.deepEqual(a.deploymentRoster,roster);
 w.awaitDeployment(a);assert.equal(w.deploy(a.id,{unit:'MS_14A'}),true);assert.deepEqual(a.deploymentRoster,roster);
});
test('kill score and opposing gauge use victim COST, capturing awards 200 once per participant',()=>{
 const w=new World(data,false,data.battleMap),a=w.add('a',false,1000,1000),b=w.add('b',false,1500,1000,'RX_78_1');b.team=1;b.hp=1;
 w.damage(b,a,data.weapons[0],0);w.damage(b,a,data.weapons[0],0);
 assert.equal(a.score,625);assert.equal(w.match.gauge[1],4375);
 const p=w.points[0];a.x=p.x;a.y=p.y;p.capturing=a.team;p.progress=.99;
 const c=w.add('c',false,p.x+70,p.y);tick(w,10);
 assert.equal(a.score,825);assert.equal(c.score,200);tick(w,60);assert.equal(c.score,200);
 assert.equal(w.events.filter(e=>e.type==='capture').length,0);
});
test('all melee kits hit a nearby building edge and emit native hit feedback exactly once per swing',()=>{
 for(const id of ['RGM_79','MS_06F','RGM_79_G','MS_09','RX_78_1','MS_14A']){
  const map={width:4000,height:4000,spawns:[{x:500,y:500,angle:0},{x:3000,y:3000,angle:0}],points:[],obstacles:[{id:'wall',x:1700,y:1600,width:200,height:600,angle:0,hp:20000,maxHp:20000}]};
  const w=new World(data,false,map),a=w.add('a',false,1560,1800,id);a.slot=a.input.slot=0;a.angle=0;
  w.input(a.id,{slot:0,fire:true,aim:0});tick(w,1);w.input(a.id,{slot:0,fire:false,aim:0});
  tick(w,18);const house=w.map.obstacles[0];assert.ok(house.hp<20000,id);
  assert.equal(w.events.filter(e=>e.type==='hit'&&e.effect==='Cqb_Hit_1').length,1,id);
  const hp=house.hp;tick(w,5);assert.equal(house.hp,hp,id);
 }
});
test('Dom boost uses authored capacity and effect draws add colored glow',()=>{
 const w=new World(data,false),a=w.add('dom',false,1600,1600,'MS_09');a.heat=105;
 w.input(a.id,{x:1,boost:true});tick(w,1);assert.equal(a.boosting,true);assert.ok(a.heat>100);
 assert.equal(unitData(data,a).unit.boostCapacity,145);
 const calls=[];const ctx={globalAlpha:1,save(){},restore(){},translate(){},rotate(){},scale(){},drawImage(){calls.push([this.shadowColor,this.shadowBlur,this.globalCompositeOperation])}};
 for(const id of ['Cqb_Hit_1','Cqb_Fire_1_Pink_R','Beam_Fire_1_Pink','MG_Fire_1']){
  const e=data.effects[id];drawEffect(ctx,data,{['effects/'+e.texture]:{width:500,height:100}},id,0,0,.05);
 }
 assert.equal(calls.length,4);assert.ok(calls.every(c=>c[1]>0&&c[1]<=6&&c[2]==='source-over'));
});

test('duplicate units retain independent kits and each configured kit can deploy',()=>{
 const profile={inventory:{RGM_79:4},unit:'RGM_79',kit:'beam_spray',formation:Array(4).fill('RGM_79'),formationKits:['beam_spray','bazooka','machine_gun','beam_spray']};
 assert.deepEqual(normalizeFormation(profile.formation),profile.formation);
 const roster=formationLoadouts(data,profile);
 assert.deepEqual(roster.map(c=>c.kit),profile.formationKits);
 const w=new World(data,false,data.battleMap),a=w.add('a');w.equip(a,profile);
 for(const kit of profile.formationKits){w.awaitDeployment(a);assert.equal(w.deploy(a.id,{unit:'RGM_79',kit}),true);assert.equal(a.kit,kit)}
 assert.deepEqual(a.deploymentRoster,roster);
});

test('legacy stock limits formation to one copy per model',()=>{
 const profile={unit:'RX_77_2',kit:'kit_2',formation:Array(4).fill('RX_77_2')};
 const roster=formationLoadouts(data,profile);assert.equal(roster.filter(c=>c.unit==='RX_77_2').length,1);assert.equal(new Set(roster.map(c=>c.unit)).size,4);
});
