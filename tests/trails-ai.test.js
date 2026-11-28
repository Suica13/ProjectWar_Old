import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {ProjectileTrails} from "../public/projectile-trails.js";
import {World} from "../public/simulation.js";
import {botInput} from "../public/ai.js";
const data=JSON.parse(fs.readFileSync(new URL("../public/assets/rgm79.json",import.meta.url)));
test("all ranged weapons have native-colored trails, missiles and rockets use white smoke",()=>{
 for(const model of [data,...Object.values(data.roster)])for(const w of model.weapons){
  if(!w.projectile||w.projectile.tether||w.flame)continue;
  const t=w.projectile.trail;assert.ok(t);
  assert.ok(fs.existsSync(new URL("../public/assets/"+t.texture,import.meta.url)));
  if(["bazooka","missile"].includes(w.category)&&w.type!=="beam"){assert.equal(t.kind,"smoke");assert.equal(t.color,"#dddddd");}
  if(w.type==="beam"){assert.equal(t.kind,"beam");assert.equal(t.color,w.projectile.texture.includes("Yellow")?"#ffe16b":"#ff78c7");assert.ok(t.glow>0);}
 }
});
test("trails retain curved world-space history, survive impact briefly and expire/reset",()=>{
 const trails=new ProjectileTrails(data,{});
 const p={id:1,unitId:"RGM_79_G",slot:data.roster.RGM_79_G.weapons.findIndex(w=>w.category==="missile"),x:0,y:0,angle:0,speed:720,life:3,t:0};
 trails.update([p],0);p.x=40;trails.update([p],.05);p.x=65;p.y=25;p.angle=1;trails.update([p],.1);
 const points=trails.records.get(1).points;
 assert.ok(points.length>=3);assert.notEqual(points[0].y,points.at(-1).y);
 trails.update([],.2);assert.equal(trails.records.size,1);
 trails.update([],.6);assert.equal(trails.records.size,0);
 trails.update([{...p,t:1}],1.1);assert.ok(trails.records.size);
 trails.update([],0);assert.equal(trails.records.size,0);
});
test("AI spends about 35 percent of time firing and observes with delay plus aim error",()=>{
 const w=new World(data,false),a=w.add("cadence-bot",true,1000,1000),b=w.add("target",false,1800,1000);
 b.team=1-a.team;botInput(w,a,data);a.aiStyle.personality="ranged";
 let firing=0,error=0;
 for(let i=0;i<3600;i++){w.time=i/60;const input=botInput(w,a,data);firing+=Number(input.fire);error+=Math.abs(input.aim);}
 assert.ok(firing/3600>.30&&firing/3600<.40);assert.ok(error/3600>.003&&error/3600<.025);
 w.time=60;botInput(w,a,data);const observed=a.aiObservation.x;
 b.x+=150;w.time+=.01;botInput(w,a,data);assert.equal(a.aiObservation.x,observed);
 w.time+=.5;botInput(w,a,data);assert.equal(a.aiObservation.x,b.x);
 assert.ok(a.aiStyle.secondary>=7);
});
