import {World} from './simulation.js';
import {TrainingWorld} from './training-world.js';

// These durable targets exist only in a local diagnostic match. Keep the
// production input, fixed simulation step, animation and rendering paths.
export function createPerformanceWorld(data,map,scenario,pilotId){
 const loadout={unit:'RGM_79_G'};
 data={...data,battleMap:map};
 if(scenario==='idle20'){
  const world=new TrainingWorld(data,pilotId,loadout,'Pilot');
  world.deploy(pilotId,loadout);
  while(world.actors.size<20)world.spawnEnemy('RGM_79',false);
  return world;
 }
 if(scenario!=='battle50'&&scenario!=='battle100')throw Error('Unknown performance scenario');
 const world=new World(data,false,map),count=scenario==='battle50'?50:100;
 const models=['RGM_79_G','MS_06F','MS_09','RX_77_2','MS_07B','MS_14A','EMS_10','RX_79_G','RX_75_MP']
  .filter(id=>id===data.unit.id||data.roster[id]);
 const rows=Math.ceil(Math.sqrt(count/2)),cx=map.width/2,cy=map.height/2;
 world.aiSeed=123;world.match.phase='active';world.match.actionStartedAt=-10;
 world.match.gauge=[1e9,1e9];world.match.maxGauge=[1e9,1e9];
 for(let i=0;i<count;i++){
  const team=i%2,index=Math.floor(i/2),x=i?cx+(team?1:-1)*(200+Math.floor(index/rows)*95):cx;
  const y=i?cy+(index%rows-(rows-1)/2)*95:cy;
  const actor=world.add(i?'bench-'+i:pilotId,i!==0,x,y,models[i%models.length]||data.unit.id);
  actor.team=team;actor.hp=1e9;actor.en=1e9;
 }
 return world;
}

