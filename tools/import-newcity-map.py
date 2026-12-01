"""Import the native NewCity 3v3 TMX, embedded tiles and MOD building assets."""
from pathlib import Path
import xml.etree.ElementTree as ET
import base64,gzip,struct,json,math,re,shutil
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
MOD=Path(r'E:/RustedWarfare_Reunion/mods/units/GW_BattleUniverse_Main')
SOURCE=MOD/'Maps/NewCity[3v3]_PVP_01.tmx'
OUT=ROOT/'public/assets/maps/NEWCITY_01';OUT.mkdir(parents=True,exist_ok=True)
r=ET.parse(SOURCE).getroot();cols=int(r.get('width'));rows=int(r.get('height'));tw=int(r.get('tilewidth'));scale=2
m=dict(id='NEWCITY_01',name='[M]\u65b0\u90fd\u5e02',source=SOURCE.name,width=cols*tw*scale,height=rows*tw*scale,columns=cols,rows=rows,tileWidth=tw*scale,tileHeight=tw*scale,tilesets=[],layers=[],sprites=[],obstacles=[],bases=[],points=[],terrainChunks=[])
props=lambda e:{p.get('name'):p.get('value',p.text or '') for p in e.findall('./properties/property')}
markers={};atlases={}
for t in r.findall('tileset'):
 first=int(t.get('firstgid'));pr=props(t)
 for tile in t.findall('tile'):markers[first+int(tile.get('id'))]=props(tile)
 if 'embedded_png' not in pr:continue
 name=t.get('name')+'.png';(OUT/name).write_bytes(base64.b64decode(pr['embedded_png']))
 ts=dict(firstgid=first,tileWidth=int(t.get('tilewidth')),tileHeight=int(t.get('tileheight')),columns=int(t.get('columns')),file='maps/NEWCITY_01/'+name)
 m['tilesets'].append(ts);atlases[first]=Image.open(OUT/name).convert('RGBA')
terrain=Image.new('RGBA',(cols*tw,rows*tw),(40,40,40,255));tilecache={};bases=[];points=[]
for layer in r.findall('layer'):
 d=layer.find('data');values=list(struct.unpack('<'+str(cols*rows)+'I',gzip.decompress(base64.b64decode(d.text))))
 if layer.get('visible')=='0':continue
 clean=[]
 for i,raw in enumerate(values):
  gid=raw&0x1fffffff;pr=markers.get(gid,{})
  if pr.get('unit')=='commandCenter':bases.append((int(pr['team']),(i%cols+.5)*tw*scale,(i//cols+.5)*tw*scale))
  if 'res_pool' in pr:points.append(((i%cols+.5)*tw*scale,(i//cols+.5)*tw*scale))
  if not gid or pr:clean.append(0);continue
  clean.append(raw)
  if raw not in tilecache:
   ts=next(t for t in reversed(m['tilesets']) if t['firstgid']<=gid);n=gid-ts['firstgid'];w=ts['tileWidth'];h=ts['tileHeight'];x=n%ts['columns']*w;y=n//ts['columns']*h
   im=atlases[ts['firstgid']].crop((x,y,x+w,y+h))
   if raw&0x20000000:im=im.transpose(Image.Transpose.TRANSPOSE)
   if raw&0x80000000:im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
   if raw&0x40000000:im=im.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
   tilecache[raw]=im.resize((tw,tw),Image.Resampling.NEAREST)
  terrain.alpha_composite(tilecache[raw],((i%cols)*tw,(i//cols)*tw))
 m['layers'].append(dict(name=layer.get('name'),tiles=clean))
for owner in [0,1]:
 group=sorted([b for b in bases if b[0]%2==owner],key=lambda b:b[2])
 for index,(_,x,y) in enumerate(group):
  label=('ABC' if owner==0 else 'XYZ')[index]
  m['bases'].append(dict(id='base-'+label,name=str([2,1,3][index]),number=[2,1,3][index],owner=owner,x=x,y=y,angle=0 if owner==0 else math.pi))
m['spawns']=[next(b for b in m['bases'] if b['owner']==owner) for owner in [0,1]]
# ProjectWar capture layout: four outer points plus one central point.
for number in [1,2,7,10,11]:
 if number==7:
  x=(points[6][0]+points[7][0])/2;y=(points[6][1]+points[7][1])/2
 else:
  x,y=points[number-1];x+=(m['width']/2-x)*.25
 m['points'].append(dict(id='point-'+str(number),name=str(number),number=number,x=x,y=y,radius=180))
for point in m['points']:
 for texture in ['ControlPoint_A_Light.png','ControlPoint_A.png']:
  m['sprites'].append(dict(file='maps/PVP_HK_01/'+texture,x=point['x'],y=point['y'],width=200,height=248,angle=0,pivotX=.5,pivotY=.5,label='ControlPoint_A'))
for obj in r.findall('./objectgroup/object'):
 kind=props(obj).get('unit','');house=kind.startswith('House_HK');woods=kind.startswith('Woods_1')
 if not house and not woods:raise ValueError('Unknown map object '+kind)
 ini=MOD/('Units/Buildings/Wall/Stage/House_HK/' if house else 'Units/Buildings/Wall/Stage/Woods_1/')/(kind+'.ini')
 text=ini.read_text(encoding='utf-8-sig');image=MOD/'Units/Buildings/Wall/Image'/('House' if house else 'Woods')/(kind+'.png')
 shutil.copyfile(image,OUT/image.name);im=Image.open(image)
 factor=(4 if house else 1.5)*scale
 # TMX unit rectangles locate the unit center; native buildings face north (-90 degrees).
 x=(float(obj.get('x'))+float(obj.get('width'))/2)*scale;y=(float(obj.get('y'))+float(obj.get('height'))/2)*scale
 angle=math.radians(float(obj.get('rotation','-90'))+90)
 if house:x-=10*scale;y+=10*scale
 sprite=dict(x=x,y=y,width=im.width*factor,height=im.height*factor,angle=angle,pivotX=.5,pivotY=.5,file='maps/NEWCITY_01/'+image.name,order=0)
 if woods:sprite['canopy']=True
 if house:
  bid='newcity-building-'+obj.get('id');sprite['buildingId']=bid
  footprint=list(map(int,re.search(r'^footprint:\s*(.*)',text,re.M)[1].split(',')))
  w=(footprint[2]-footprint[0]+1)*tw*scale;h=(footprint[3]-footprint[1]+1)*tw*scale
  m['obstacles'].append(dict(id=bid,x=x,y=y,width=w,height=h,angle=angle,hp=20000,maxHp=20000))
  dead=image.with_name(kind+'_Dead.png')
  if dead.exists():shutil.copyfile(dead,OUT/dead.name);sprite['destroyedFile']='maps/NEWCITY_01/'+dead.name
 m['sprites'].append(sprite)
# Tile batches retain original pixels with a two-pixel gutter on every edge.
size=512;pad=2
for y in range(0,terrain.height,size):
 for x in range(0,terrain.width,size):
  w=min(size,terrain.width-x);h=min(size,terrain.height-y)
  im=terrain.crop((max(0,x-pad),max(0,y-pad),min(terrain.width,x+w+pad),min(terrain.height,y+h+pad)))
  # Clamp only external map borders; internal gutters use their actual neighboring pixels.
  canvas=Image.new('RGBA',(w+pad*2,h+pad*2));dx=pad if x==0 else 0;dy=pad if y==0 else 0;canvas.paste(im,(dx,dy))
  if x==0:canvas.paste(canvas.crop((pad,0,pad+1,canvas.height)).resize((pad,canvas.height)),(0,0))
  if y==0:canvas.paste(canvas.crop((0,pad,canvas.width,pad+1)).resize((canvas.width,pad)),(0,0))
  if x+w==terrain.width:canvas.paste(canvas.crop((w+pad-1,0,w+pad,canvas.height)).resize((pad,canvas.height)),(w+pad,0))
  if y+h==terrain.height:canvas.paste(canvas.crop((0,h+pad-1,canvas.width,h+pad)).resize((canvas.width,pad)),(0,h+pad))
  name=f'terrain-{x//size}-{y//size}.webp';canvas.save(OUT/name,lossless=True,method=4)
  m['terrainChunks'].append(dict(file='maps/NEWCITY_01/'+name,x=x*scale,y=y*scale,width=w*scale,height=h*scale,padding=pad))
preview=terrain.copy()
for s in m['sprites']:
 im=Image.open(ROOT/'public/assets'/s['file']).convert('RGBA').resize((round(s['width']/scale),round(s['height']/scale)),Image.Resampling.NEAREST)
 im=im.rotate(-math.degrees(s['angle']),resample=Image.Resampling.NEAREST,expand=True)
 preview.alpha_composite(im,(round(s['x']/scale-im.width/2),round(s['y']/scale-im.height/2)))
preview.thumbnail((1600,1000),Image.Resampling.NEAREST);preview.save(OUT/'preview.png')
(OUT/'map.json').write_text(json.dumps(m,separators=(',',':')),encoding='utf-8')
(ROOT/'public/newcity-map.js').write_text('// Generated by tools/import-newcity-map.py\nexport const NEWCITY_MAP='+json.dumps(m,separators=(',',':'))+';\n',encoding='utf-8')
print(json.dumps(dict(size=[m['width'],m['height']],buildings=len(m['obstacles']),sprites=len(m['sprites']),bases=len(m['bases']),points=len(m['points']),chunks=len(m['terrainChunks']))))
