import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { boundedViewAim, MIN_ZOOM } from "../public/combat-view.js";
import { World } from "../public/simulation.js";
import { unitData } from "../public/catalog.js";
import { visible, actorLocalPose } from "../public/skeleton.js";
const data=JSON.parse(fs.readFileSync(new URL('../public/assets/rgm79.json',import.meta.url)));
test('furthest-view aim reaches every edge at all zooms and camera offsets',()=>{
 for(const zoom of [MIN_ZOOM,.5,1.25]) for(const pan of [{x:0,y:0},{x:600,y:-400}])
 for(const x of [0,960,1920]) for(const y of [0,640,1080]) {
  const p=boundedViewAim((x-960)/zoom+pan.x,(y-640)/zoom+pan.y,pan);
  assert.ok(Math.abs(960+(p.x-pan.x)*zoom-x)<1e-8);
  assert.ok(Math.abs(640+(p.y-pan.y)*zoom-y)<1e-8);
 }
 const p=boundedViewAim(1e6,-1e6,{x:400,y:200});
 assert.equal(p.x,400+960/MIN_ZOOM);assert.equal(p.y,200-640/MIN_ZOOM);
});


test('Zaku uses its native attacking axe layer with no synthetic F layer',()=>{
 const m=data.roster.MS_06F,a={unitId:'MS_06F',kit:'machine_gun',slot:0,attack:{slot:0,comboIndex:0}};
 const shown=m.unit.layers.filter(l=>l.texture==='ZN_HeatHawk.png'&&visible(l,a,m));
 assert.equal(shown.length,1);assert.equal(shown[0].visibleWhen.weaponDisplayIndex,11);
 assert.ok(!m.unit.layers.some(l=>l.name==='ZN_HeatHawk_AF_F'));
});
