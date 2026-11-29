// Deterministic, cached terrain: the star field is painted once, never per frame.
export const SPACE_MAP={id:'SPACE_TRAINING',name:'宇宙 · 残骸宙域',environment:'space',width:6400,height:4200,tileWidth:32,tileHeight:32,columns:200,tilesets:[],layers:[{tiles:[]}],sprites:[],obstacles:[],spawns:[{x:700,y:2100,angle:0},{x:5700,y:2100,angle:Math.PI}],points:[{id:'space-north',number:1,x:3200,y:1000,radius:180,owner:null},{id:'space-center',number:2,x:3200,y:2100,radius:180,owner:null},{id:'space-south',number:3,x:3200,y:3200,radius:180,owner:null}]};
for(let i=0;i<18;i++){const x=1900+(i%6)*520,y=450+Math.floor(i/6)*1500+(i%2)*230;SPACE_MAP.obstacles.push({id:'asteroid-'+i,x,y,width:100+(i%3)*35,height:90+(i%4)*25,angle:i*.67,hp:100000});}
export function createSpaceTerrain(map=SPACE_MAP,destroyed=new Set()){
 const c=document.createElement('canvas');c.width=1600;c.height=1050;c.worldWidth=map.width;c.worldHeight=map.height;c.destroyedKey=[...destroyed].join(',');const g=c.getContext('2d');g.scale(.25,.25);
 g.fillStyle='#080e19';g.fillRect(0,0,map.width,map.height);let seed=8123;const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<1400;i++){const x=rnd()*map.width,y=rnd()*map.height,r=rnd()*2+1;g.fillStyle=i%9?'#526274':'#9daeb9';g.fillRect(x,y,r*2,r*2);}
 for(const o of map.obstacles){g.save();if(destroyed.has(o.id))g.globalAlpha=0;g.translate(o.x,o.y);g.rotate(o.angle);g.fillStyle='#424b54';g.strokeStyle='#68717a';g.lineWidth=4;g.beginPath();for(let j=0;j<9;j++){const a=j/9*Math.PI*2,r=.75+rnd()*.25;g.lineTo(Math.cos(a)*o.width*.65*r,Math.sin(a)*o.height*.65*r);}g.closePath();g.fill();g.stroke();g.fillStyle='#272f3a';for(let j=0;j<4;j++){g.beginPath();g.ellipse((rnd()-.5)*o.width*.6,(rnd()-.5)*o.height*.6,8+rnd()*12,7+rnd()*9,0,0,Math.PI*2);g.fill();}g.restore();}
 for(const [i,p]of map.spawns.entries()){g.save();g.translate(p.x,p.y);g.strokeStyle=i?'#76515e':'#426c7e';g.lineWidth=8;g.strokeRect(-280,-300,560,600);g.fillStyle='#26333e';for(const y of [-350,330]){g.fillRect(-340,y,680,36);g.fillStyle='#52616c';for(let x=-300;x<330;x+=75)g.fillRect(x,y+6,46,22);g.fillStyle='#26333e';}g.restore();}
 return c;
}
