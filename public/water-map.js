import {riverDistance} from './pvp-maps.js';

export const WATER_TEST_MAP={
 id:'WATER_TEST',name:'水面测试场',width:3200,height:2200,tileWidth:32,tileHeight:32,columns:100,
 tilesets:[],layers:[{tiles:[]}],sprites:[],obstacles:[],
 waterRegions:[{x:800,y:0,width:1600,height:2200}],
 dryRegions:[{x:760,y:920,width:1680,height:360}],
 spawns:[{x:450,y:600,angle:0},{x:2750,y:600,angle:Math.PI}],
 points:[{id:'water-point',number:1,x:1600,y:1700,radius:180,owner:null}],
};
export function waterAt(map,actor){
 if(!actor)return false;
 if(map?.waterTileMask){const x=Math.floor(actor.x/map.tileWidth),y=Math.floor(actor.y/map.tileHeight);return x>=0&&y>=0&&x<map.columns&&y<map.rows&&map.waterTileMask[y*map.columns+x]==='1';}
 const contains=r=>actor.x>=r.x&&actor.x<r.x+r.width&&actor.y>=r.y&&actor.y<r.y+r.height;
 return (!!map?.waterRegions?.some(contains)||(map?.river&&riverDistance(map,actor.x,actor.y)<=map.river.width/2))&&!map?.dryRegions?.some(contains);
}
export function isSubmerged(map,actor){return (actor?.elevation??1)<=-15&&!!waterAt(map,actor);}
export function advanceHeight(map,a,dt,flightHeight=30){
 if(map?.environment==='space'&&!a.entryActive){a.verticalSpeed=0;a.elevation??=1;return false;}
 const previous=a.elevation??1,water=waterAt(map,a),floor=water?-15:1;
 if(a.flying&&!a.stun){a.verticalSpeed=0;a.elevation=previous+Math.min(45*dt,Math.max(-80*dt,flightHeight-previous));}
 else if(water){a.verticalSpeed=Math.max(-35,(a.verticalSpeed||0)-30*dt);a.elevation=Math.max(floor,previous+a.verticalSpeed*dt);if(a.elevation===floor)a.verticalSpeed=0;}
 else {a.verticalSpeed=0;const target=a.boosting&&!a.stun&&!a.tankMovement?5:1;a.elevation=previous+Math.min(45*dt,Math.max(-80*dt,target-previous));}
 return previous>floor&&a.elevation===floor;
}
export function createWaterTerrain(map=WATER_TEST_MAP){
 const canvas=document.createElement('canvas');canvas.width=1600;canvas.height=1100;
 canvas.worldWidth=map.width;canvas.worldHeight=map.height;canvas.destroyedKey='';
 const ctx=canvas.getContext('2d');ctx.scale(.5,.5);ctx.fillStyle='#515959';ctx.fillRect(0,0,map.width,map.height);
 ctx.strokeStyle='#626969';ctx.lineWidth=1;
 for(let x=0;x<map.width;x+=64){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,map.height);ctx.stroke();}
 for(let y=0;y<map.height;y+=64){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(map.width,y);ctx.stroke();}
 ctx.fillStyle='#254954';ctx.fillRect(800,0,1600,2200);
 ctx.strokeStyle='#59808a50';ctx.lineWidth=2;
 for(let y=12;y<2200;y+=20)for(let x=800;x<2400;x+=64){ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+16,y-5,x+32,y);ctx.stroke();}
 ctx.fillStyle='#8a918b';ctx.fillRect(784,0,16,2200);ctx.fillRect(2400,0,16,2200);
 ctx.fillStyle='#62696b';ctx.fillRect(760,920,1680,360);ctx.fillStyle='#a1a69c';ctx.fillRect(760,920,1680,12);ctx.fillRect(760,1268,1680,12);
 ctx.strokeStyle='#b4aa7a';ctx.setLineDash([30,24]);ctx.beginPath();ctx.moveTo(760,1100);ctx.lineTo(2440,1100);ctx.stroke();ctx.setLineDash([]);
 for(const p of map.spawns){ctx.strokeStyle='#b3b8ab';ctx.strokeRect(p.x-150,p.y-150,300,300);}
 return canvas;
}
