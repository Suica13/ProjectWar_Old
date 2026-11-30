from pathlib import Path
import json,hashlib,re,shutil,os
root=Path('public/assets').resolve();docs=[];refs=[]
files=list(Path('data/armaments').rglob('*.json'))+[Path('data/unit-abilities.json')]+list((root/'units').glob('*/source-unit.json'))
for p in files:
 obj=json.loads(p.read_text(encoding='utf-8-sig'));unit=obj.get('unit') if isinstance(obj.get('unit'),str) else obj.get('unit',{}).get('id') if isinstance(obj.get('unit'),dict) else obj.get('sourceUnit')
 if p.parent.name=='profiles':unit=p.stem
 if p.name=='source-unit.json':unit=p.parent.name
 def record(parent,key,value,absolute=False):
  if not isinstance(value,str) or not value.lower().endswith('.png'):return
  if value.startswith('@/'):target=root/value[2:];mode='at'
  elif absolute or value.startswith(('weapons/','shields/','shared/')):target=root/value;mode='root'
  elif unit:target=root/'units'/unit/value;mode='unit'
  else:return
  target=target.resolve()
  if target.is_relative_to(root) and target.exists():refs.append((parent,key,target,mode,unit))
 def walk(v):
  if isinstance(v,dict):
   for k,x in v.items():
    if k=='textures' and isinstance(x,dict):
     for key,value in x.items():record(x,key,value,not bool(unit) or 'presentation' in obj and x is obj.get('presentation',{}).get('textures'))
    elif k=='materials' and isinstance(x,dict) and 'textures' not in x:
     for key,value in x.items():record(x,key,value)
    elif k=='art':record(v,k,x,True)
    else:walk(x)
  elif isinstance(v,list):
   for x in v:walk(x)
 walk(obj);docs.append((p,obj))
groups={}
for _,_,file,_,_ in refs:
 if not (re.search(r'weapon|shield|boost|thrust|saber|rifle|dagger|bazooka|cannon|lance|sword|gun|piercer|_mg',str(file),re.I)):continue
 digest=hashlib.sha256(file.read_bytes()).hexdigest();groups.setdefault(digest,set()).add(file)
replace={};saved=0
for digest,files in groups.items():
 if len(files)<2:continue
 dest=root/'shared/equipment'/f'{digest}.png';dest.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(next(iter(files)),dest)
 for f in files:replace[f]=dest;saved+=f.stat().st_size
 saved-=dest.stat().st_size
for parent,key,file,mode,unit in refs:
 if file not in replace:continue
 rel=replace[file].relative_to(root).as_posix();parent[key]='@/'+rel if mode=='at' else rel if mode=='root' else os.path.relpath(replace[file],root/'units'/unit).replace('\\','/')
for p,obj in docs:
 updated=json.dumps(obj,ensure_ascii=False,indent=2)+'\n'
 # Only rewrite files whose references changed.
 old=json.loads(p.read_text(encoding='utf-8-sig'))
 if old!=obj:p.write_text(updated,encoding='utf-8',newline='\n')
for old in replace:
 if not old.is_relative_to(root):raise RuntimeError('Unsafe path')
 old.unlink()
report={'removedFiles':len(replace),'uniqueSharedTextures':len(set(replace.values())),'bytesSaved':saved}
Path('data/equipment-texture-dedup.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf-8');print(report)
