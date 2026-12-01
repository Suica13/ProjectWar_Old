"""Import native forest/island TMX terrain, water, tree canopy and control markers."""
from pathlib import Path
import xml.etree.ElementTree as E
import base64,gzip,zlib,struct,json,math,shutil
from PIL import Image
ROOT=Path(__file__).resolve().parents[1]
MOD=Path('E:/RustedWarfare_Reunion/mods/units/GW_BattleUniverse_Main')
props=lambda e:{p.get('name'):p.get('value',p.text or '') for p in e.findall('./properties/property')}
configs=[('DenseForestRegion[1v1]_PVP_01','DENSE_FOREST','[S]\u5bc6\u6797\u5730\u5e26'),('CucuruzDoansIsland[2v2]_PVP_01','DOANS_ISLAND','[S]\u5e93\u5e93\u9c81\u65af\u591a\u5b89\u4e4b\u5c9b')]
maps=[]
for source,ident,name in configs:
 src=MOD/'Maps'/(source+'.tmx');out=ROOT/'public/assets/maps'/ident;out.mkdir(parents=True,exist_ok=True);shutil.copyfile(src,out/src.name)
 r=E.parse(src).getroot();cols=int(r.get('width'));rows=int(r.get('height'));tile=int(r.get('tilewidth'));scale=40/tile
 m=dict(id=ident,name=name,source=src.name,width=cols*tile*scale,height=rows*tile*scale,columns=cols,rows=rows,tileWidth=tile*scale,tileHeight=tile*scale,tilesets=[],layers=[],sprites=[],obstacles=[],bases=[],points=[],terrainChunks=[],preview='maps/'+ident+'/preview.png')
 markers={};atlases={}
 for t in r.findall('tileset'):
  first=int(t.get('firstgid'));pr=props(t)
  for ti in t.findall('tile'):markers[first+int(ti.get('id'))]=props(ti)
  if 'embedded_png' not in pr:continue
  file='atlas-'+str(first)+'.png';(out/file).write_bytes(base64.b64decode(pr['embedded_png']));atlases[first]=Image.open(out/file).convert('RGBA')
  m['tilesets'].append(dict(firstgid=first,tileWidth=int(t.get('tilewidth')),tileHeight=int(t.get('tileheight')),columns=int(t.get('columns')),file='maps/'+ident+'/'+file))
 terrain=Image.new('RGBA',(cols*tile,rows*tile),(42,48,40,255));cache={};water=['0']*(cols*rows);mountain=['0']*(cols*rows);forest=['0']*(cols*rows);bases=[];points=[];trees=[]
 for layer in r.findall('layer'):
  if layer.get('visible')=='0':continue
  d=layer.find('data');b=base64.b64decode(d.text);b=gzip.decompress(b) if d.get('compression')=='gzip' else zlib.decompress(b)
  values=struct.unpack('<'+'I'*(cols*rows),b);clean=[]
  for i,raw in enumerate(values):
   gid=raw&0x1fffffff;pr=markers.get(gid,{});x=(i%cols+.5)*tile*scale;y=(i//cols+.5)*tile*scale
   if layer.get('name')=='Ground':water[i]='1' if 'water' in pr else '0';mountain[i]='1' if 'large-cliff' in pr or 'cliff' in pr else '0'
   if pr.get('unit')=='commandCenter':bases.append((int(pr['team']),x,y))
   if 'res_pool' in pr:points.append((x,y))
   if pr.get('unit')=='tree':trees.append((x,y,'Woods_1_'+chr(65+i%6),tile*scale*3));forest[i]='1'
   if not gid or 'unit' in pr or 'res_pool' in pr:clean.append(0);continue
   clean.append(raw)
   if raw not in cache:
    ts=next(t for t in reversed(m['tilesets']) if t['firstgid']<=gid);n=gid-ts['firstgid'];w=ts['tileWidth'];h=ts['tileHeight'];xx=n%ts['columns']*w;yy=n//ts['columns']*h
    im=atlases[ts['firstgid']].crop((xx,yy,xx+w,yy+h))
    if raw&0x20000000:im=im.transpose(Image.Transpose.TRANSPOSE)
    if raw&0x80000000:im=im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    if raw&0x40000000:im=im.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    cache[raw]=im.resize((tile,tile),Image.Resampling.NEAREST)
   terrain.alpha_composite(cache[raw],(i%cols*tile,i//cols*tile))
  m['layers'].append(dict(name=layer.get('name'),tiles=clean))
 for o in r.findall('./objectgroup/object'):
  kind=props(o).get('unit','');x=(float(o.get('x'))+float(o.get('width','0'))/2)*scale;y=(float(o.get('y'))+float(o.get('height','0'))/2)*scale
  if kind.startswith('Woods_1'):trees.append((x,y,kind,150))
  elif kind!='StrategicLocation':raise ValueError('Unmapped object '+kind)
 for x,y,kind,size in trees:
  image=MOD/'Units/Buildings/Wall/Image/Woods'/(kind+'.png');shutil.copyfile(image,out/image.name)
  im=Image.open(image);m['sprites'].append(dict(file='maps/'+ident+'/'+image.name,x=x,y=y,width=im.width*3,height=im.height*3,angle=0,pivotX=.5,pivotY=.5,canopy=True))
 for owner in [0,1]:
  for i,(_,x,y) in enumerate(sorted((b for b in bases if b[0]%2==owner),key=lambda b:b[2])):
   m['bases'].append(dict(id=ident+'-base-'+str(owner)+'-'+str(i),name=str(i+1),number=i+1,owner=owner,x=x,y=y,angle=owner*math.pi))
 m['spawns']=[next(b for b in m['bases'] if b['owner']==owner) for owner in [0,1]]
 for i,(x,y) in enumerate(points):
  m['points'].append(dict(id=ident+'-point-'+str(i),number=i+1,name=str(i+1),x=x,y=y,radius=180))
  for texture in ['ControlPoint_A_Light.png','ControlPoint_A.png']:m['sprites'].append(dict(file='maps/PVP_HK_01/'+texture,x=x,y=y,width=200,height=248,angle=0,pivotX=.5,pivotY=.5))
 m['waterTileMask']=''.join(water);m['mountainTileMask']=''.join(mountain);m['forestTileMask']=''.join(forest)
 size=512;pad=2
 for y in range(0,terrain.height,size):
  for x in range(0,terrain.width,size):
   w=min(size,terrain.width-x);h=min(size,terrain.height-y);im=terrain.crop((x-pad,y-pad,x+w+pad,y+h+pad));file=f'terrain-{x//size}-{y//size}.webp';im.save(out/file,lossless=True,method=4)
   m['terrainChunks'].append(dict(file='maps/'+ident+'/'+file,x=x*scale,y=y*scale,width=w*scale,height=h*scale,padding=pad))
 preview=terrain.copy()
 for s in m['sprites']:
  im=Image.open(ROOT/'public/assets'/s['file']).convert('RGBA').resize((round(s['width']/scale),round(s['height']/scale)),Image.Resampling.NEAREST)
  preview.alpha_composite(im,(round(s['x']/scale-im.width/2),round(s['y']/scale-im.height/2)))
 preview.thumbnail((1200,800),Image.Resampling.NEAREST);preview.save(out/'preview.png')
 (out/'map.json').write_text(json.dumps(m,separators=(',',':')),encoding='utf-8');maps.append(m)
 print(ident,'bases',len(bases),'points',len(points),'trees',len(trees),'water',water.count('1'))
(ROOT/'public/native-pvp-maps.js').write_text('// Generated by tools/import-native-pvp-maps.py\nexport const NATIVE_PVP_MAPS='+json.dumps(maps,separators=(',',':'))+';\n',encoding='utf-8')
