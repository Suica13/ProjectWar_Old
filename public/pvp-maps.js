// Authored 600 x 400 layouts; 32 world units per tile. Mirrored cover keeps travel fair.
const riverSegments=new WeakMap();
const W=19200,H=12800,atlas='maps/pvp/objects.png';
function seedRandom(seed){return()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);}
function baseMap(id,name,environment){const bases=[];for(let team=0;team<2;team++)for(let i=0;i<3;i++)bases.push({id:`${id}-base-${team}-${i}`,owner:team,number:[2,1,3][i],name:String([2,1,3][i]),x:team?W-1500:1500,y:2400+i*4000,angle:team?Math.PI:0});return{id,name,environment,proceduralTheme:'orbital',width:W,height:H,columns:600,rows:400,tileWidth:32,tileHeight:32,tilesets:[],layers:[{tiles:[]}],sprites:[],obstacles:[],bases,spawns:[bases[1],bases[4]],points:[2400,6400,10000].map((y,i)=>({id:id+'-point-'+i,number:[2,1,3][i],name:String([2,1,3][i]),x:W/2,y,radius:220})),waterRegions:[],dryRegions:[],mountainRegions:[]};}
function add(map,x,y,size,cell,hp=0,angle=0,shape=1){const id=map.id+'-cover-'+map.sprites.length;map.sprites.push({file:atlas,canopy:cell<2,atlasCell:cell,x,y,width:size,height:size*shape,pivotX:.5,pivotY:.5,angle,buildingId:hp?id:undefined});if(hp)map.obstacles.push({id,x,y,width:size*.62,height:size*shape*.62,angle,hp,nonBlocking:cell<2,material:cell<2?"tree":"structure"});}
function safe(map,x,y,size){const clearance=size*.65+180;return ![...map.bases,...map.points].some(p=>Math.hypot(x-p.x,y-p.y)<clearance+480)&&![2400,6400,10400].some(road=>Math.abs(y-road)<clearance+180)&&Math.abs(x-W/2)>clearance+180;}
export const ORBITAL_PVP_MAP=baseMap('ORBITAL_FRONT_3BASE','[L]\u788e\u661f\u6218\u7ebf','space');
{
 const m=ORBITAL_PVP_MAP,r=seedRandom(8803);
 for(let i=0;i<65;i++){const x=320+r()*8700,y=320+r()*(H-640),size=160+r()*360;if(!safe(m,x,y,size))continue;for(const xx of [x,W-x])add(m,xx,y,size,i%5===0?10:8+i%2,45000+i%4*15000,(r()-.5)*1.1);}
 for(let i=0;i<70;i++){const x=r()*W,y=r()*H;add(m,x,y,55+r()*100,i%2?12:13);}
 for(const b of m.bases){add(m,b.x,b.y,900,15);add(m,b.x+(b.owner?-720:720),b.y-680,550,11,90000);}
 for(const p of m.points){add(m,p.x,p.y,1700,8);add(m,p.x,p.y,1250,15);}
 for(const p of m.points)for(const side of [-1,1])add(m,p.x+side*800,p.y-450,600,10,110000,side*.3);
}
export function riverDistance(map,x,y){
 const river=map.river;if(!river)return Infinity;
 let segments=riverSegments.get(river);
 if(!segments){segments=[];for(let i=1;i<river.points.length;i++){const a=river.points[i-1],b=river.points[i],dx=b.x-a.x,dy=b.y-a.y;segments.push({x:a.x,y:a.y,dx,dy,len:dx*dx+dy*dy,minX:Math.min(a.x,b.x),maxX:Math.max(a.x,b.x),minY:Math.min(a.y,b.y),maxY:Math.max(a.y,b.y)});}riverSegments.set(river,segments);}
 let best=Infinity;
 for(const s of segments){
 const bx=Math.max(s.minX-x,0,x-s.maxX),by=Math.max(s.minY-y,0,y-s.maxY);
 if(bx*bx+by*by>=best)continue;
 const px=x-s.x,py=y-s.y,t=s.len?Math.max(0,Math.min(1,(px*s.dx+py*s.dy)/s.len)):0,dx=px-s.dx*t,dy=py-s.dy*t;
 best=Math.min(best,dx*dx+dy*dy);
 }return Math.sqrt(best);
}
export const NEW_PVP_MAPS=[ORBITAL_PVP_MAP];
