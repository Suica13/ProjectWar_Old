import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {World} from '../public/simulation.js';import {unitData} from '../public/catalog.js';import {muzzlePosition,visible} from '../public/skeleton.js';import {replaceShield} from '../public/weapon-loadout.js';import {shieldBoxes} from '../public/shield-hitbox.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));
for(const id of ['RGM_79','GAT_X105','GAT_X207'])test(`${id} head vulcan alternates actual muzzle positions for all sixteen shots`,()=>{
 const world=new World(data,false),a=world.add('p',false,1500,1500,id),m=unitData(data,a),slot=m.weapons.findIndex(w=>w.id==='Common_DoubleVulcan_MS');assert.ok(slot>=0);
 a.angle=0;a.secondaryRemaining=16;const positions=[];
 for(let i=0;i<16;i++){world.emit(a,slot,true);assert.equal(a.shotBarrels[slot],i%2);positions.push(muzzlePosition(data,a,slot,world.time));a.secondaryRemaining--;world.time+=.1;}
 for(let i=1;i<16;i++){assert.ok(Math.hypot(positions[i].x-positions[i-1].x,positions[i].y-positions[i-1].y)>10);assert.ok((positions[i].y-positions[i-1].y)*(i%2?1:-1)<0);}
});
test('all imported shield layers have an equipped editable shield by default',()=>{
 for(const model of [data,...Object.values(data.roster)]){
  if(!model.unit.layers.some(l=>l.visibleWhen?.shieldVisible)||!(model.unit.shield?.hp>0))continue;
  const world=new World(data,false),a=world.add('p',false,1500,1500,model.unit.id),m=unitData(data,a);
  assert.ok(m.shieldEquipment.default,model.unit.id);assert.ok(a.shield>0,model.unit.id);assert.ok(shieldBoxes(m,a,0).length,model.unit.id);
  for(const layer of m.unit.layers.filter(l=>l.visibleWhen?.shieldVisible))assert.ok(fs.existsSync('public/assets/'+m.unit.materials.textures[layer.texture].replace(/^@\//,'')),model.unit.id);
 }
});
for(const id of ['GAT_X207','GAT_X303'])test(`${id} PS shield switches once, disappears when broken or unequipped`,()=>{
 const world=new World(data,false),a=world.add('p',false,1500,1500,id);let m=unitData(data,a);
 const shown=()=>m.unit.layers.filter(l=>l.visibleWhen?.shieldVisible&&visible(l,a,m,0));
 assert.equal(shown().length,1);assert.match(shown()[0].texture,/_PS$/);a.psRequested=false;assert.equal(shown().length,1);assert.doesNotMatch(shown()[0].texture,/_PS$/);
 a.psRequested=true;a.opticalCloaked=true;assert.equal(shown().length,1);assert.doesNotMatch(shown()[0].texture,/_PS$/);a.opticalCloaked=false;
 a.shield=0;assert.equal(shown().length,0);const base=unitData(data,id),kit=replaceShield(base,base.unit.defaultWeaponKit,null);world.equip(a,{unit:id,kit});m=unitData(data,a);assert.equal(a.shield,0);assert.equal(m.unit.layers.filter(l=>/Shield/.test(l.name)).length,0);
});
