import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {NEWCITY_MAP as map} from '../public/newcity-map.js';import {World} from '../public/simulation.js';import {TrainingWorld} from '../public/training.js';import {teamSpawn,circleHitsMap,mapRayHit,mapMovementRayHit} from '../public/battle-map.js';import {deploymentPoints} from '../public/deployment-points.js';
const data=JSON.parse(fs.readFileSync('public/assets/rgm79.json'));data.battleMap=map;
test('training waits for explicit first deployment, places three targets nearby and skips intro',()=>{const w=new TrainingWorld(data,'p',{unit:'RGM_79'},'Pilot');for(let i=0;i<35;i++)w.step(1);assert.equal(w.actors.get('p').hp,0);assert.equal(w.actors.size,1);assert.equal(w.deploy('p',{unit:'RGM_79'},'base-X'),false);assert.ok(w.deploy('p',{unit:'RGM_79'},'base-C'));const a=w.actors.get('p'),c=map.bases.find(b=>b.id==='base-C');assert.ok(Math.hypot(a.x-c.x,a.y-c.y)<=600);assert.equal(a.entryActive,false);assert.equal(a.elevation,0);assert.equal(w.actors.size,4);assert.equal(w.points.length,5);});
test('bots randomly deploy from own bases and owned points, never neutral/enemy points',()=>{const w=new World(data,false,map),a=w.add('bot',true);a.team=0;w.points[0].owner=0;w.points[1].owner=1;const allowed=deploymentPoints(w.map,w.points,0).map(p=>p.id),seen=new Set();for(let i=0;i<200;i++)seen.add(w.randomDeployment(a));assert.deepEqual([...seen].sort(),allowed.sort());for(const id of allowed){w.awaitDeployment(a);assert.ok(w.deploy(a.id,{unit:a.unitId,kit:a.kit},id));}w.awaitDeployment(a);assert.equal(w.deploy(a.id,{unit:a.unitId},'point-2'),false);});


test('native NewCity tiles, buildings and asset references are complete',()=>{
 assert.equal(map.columns,240);assert.equal(map.rows,150);assert.equal(map.width,9600);assert.equal(map.height,6000);
 assert.equal(map.obstacles.length,87);assert.ok(map.sprites.length>=map.obstacles.length);assert.equal(map.bases.length,6);
 for(const layer of map.layers)assert.equal(layer.tiles.length,240*150);
 for(const b of map.bases)assert.equal(circleHitsMap(map,b.x,b.y,32),false,b.id);
 for(const file of [...map.tilesets.map(t=>t.file),...map.terrainChunks.map(t=>t.file),...map.sprites.flatMap(s=>[s.file,s.destroyedFile].filter(Boolean))])assert.ok(fs.existsSync('public/assets/'+file),file);
 assert.ok(map.sprites.some(s=>s.destroyedFile));
 assert.ok(!fs.existsSync('public/assets/maps/HARBOR_01'));
});

test('five capture points use the requested inward and central layout',()=>{
 assert.deepEqual(map.points.map(p=>p.number),[1,2,7,10,11]);
 assert.deepEqual(map.points.map(p=>[p.x,p.y]),[[2985,300],[6585,300],[4840,3140],[2985,5340],[6585,5340]]);
 for(const p of map.points)assert.equal(circleHitsMap(map,p.x,p.y,p.radius),false,p.id);
});
