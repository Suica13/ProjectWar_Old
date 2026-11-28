import {assetUrl} from './assets.js';
import {PILOT_CATALOG} from './pilot-catalog.js';
import {STAT_LABELS,BASE_STATS,normalizePilot,remainingPoints,statCap,assignPilot,claimPilotReward} from './pilot-roster.js';
import {unitData} from './catalog.js';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const btn=(text,fn,cls='')=>{const n=el('button',cls,text);n.type='button';n.onclick=fn;return n;};
const image=(path,cls='')=>{const n=el('img',cls);n.src=path.startsWith('data:')?path:assetUrl(path);n.alt='';return n;};
export class BaseInventoryPages {
 constructor(base){this.base=base;this.kind='PMC';this.stored=false;this.page=0;this.query='';this.faction='';this.sort='stock';this.category='parts';}
 get profile(){return this.base.profile;}
 initialize(){this.profile.pilots??=[];this.profile.storageItems??=[];for(const [unit,p]of Object.entries(this.profile.unitPilots||{})){if(p.pilotId)continue;const pilot=normalizePilot({id:crypto.randomUUID(),name:p.name||'PMC',portrait:p.portrait});this.profile.pilots.push(pilot);p.pilotId=pilot.id;}}
 open(page){this.initialize();if(page==='dorm')this.dorm();else this.warehouse();}
 refresh(){this.base.save();this.base.formation();this.base.storage();if(this.base.page==='dorm')this.dorm();}
 modal(title){const d=el('dialog','base-inventory-dialog'),h=el('div','dialog-title');h.append(el('h2','',title),btn('关闭',()=>d.close()));d.append(h);document.getElementById('viewport').append(d);d.addEventListener('close',()=>d.remove());return d;}
 assigned(p){return Object.entries(this.profile.unitPilots||{}).find(([,a])=>a.pilotId===p.id)?.[0];}
 dorm(){
  const root=document.getElementById('dormContent');root.replaceChildren();
  const tabs=el('div','inventory-page-tabs'),count=el('span','inventory-summary');
  for(const [type,stored,name]of [['PMC',false,'PMC驾驶员'],['ACE',false,'ACE驾驶员'],['PMC',true,'PMC保管库'],['ACE',true,'ACE保管库']]){const b=btn(name,()=>{this.kind=type;this.stored=stored;this.page=0;this.dorm();});b.setAttribute('aria-pressed',String(this.kind===type&&this.stored===stored));tabs.append(b);}tabs.append(count);
  const tools=el('div','inventory-page-tools'),search=el('input'),filter=el('select'),sort=el('select');search.type='search';search.placeholder='搜索驾驶员';search.setAttribute('aria-label','搜索驾驶员');search.value=this.query;filter.setAttribute('aria-label','阵营筛选');sort.setAttribute('aria-label','排序');
  filter.add(new Option('全部阵营',''));for(const f of [...new Set(this.profile.pilots.map(p=>p.faction))])filter.add(new Option(f,f));filter.value=this.faction;
  for(const [key,label]of [['stock','库存顺序'],['name','名称排序'],['level','等级排序']])sort.add(new Option(label,key));sort.value=this.sort;tools.append(search,filter,sort);
  const grid=el('div','dorm-roster'),footer=el('div','inventory-page-footer'),pages=el('div','inventory-pagination'),prev=btn('上一页',()=>{this.page--;render();}),label=el('span'),next=btn('下一页',()=>{this.page++;render();});pages.append(prev,label,next);
  const create=btn('新增PMC驾驶员',()=>this.editPilot()),recruit=btn('招募ACE驾驶员',()=>this.recruit());create.id='createCustomPilot';recruit.id='recruitAcePilot';footer.append(pages,create,recruit);root.append(tabs,tools,grid,footer);
  const render=()=>{let list=this.profile.pilots.filter(p=>p.type===this.kind&&p.stored===this.stored&&(!this.faction||p.faction===this.faction)&&p.name.toLocaleLowerCase().includes(this.query.toLocaleLowerCase()));if(this.sort==='name')list.sort((a,b)=>a.name.localeCompare(b.name,'zh-CN'));if(this.sort==='level')list.sort((a,b)=>b.level-a.level);
   const total=Math.max(1,Math.ceil(list.length/10));this.page=Math.max(0,Math.min(total-1,this.page));count.textContent='驾驶员 '+list.length;label.textContent=(this.page+1)+' / '+total+' 页';prev.disabled=!this.page;next.disabled=this.page===total-1;grid.replaceChildren();
   for(const p of list.slice(this.page*10,this.page*10+10)){const card=btn('',()=>p.stored?this.reward(p):this.editPilot(p),'dorm-pilot-card');card.dataset.pilot=p.id;const portrait=el('div','dorm-portrait'),tags=el('div','dorm-pilot-tags');tags.append(el('span','',p.faction),el('span','',p.type));portrait.append(image(p.portrait),tags);const assigned=this.assigned(p);card.append(el('strong','',p.name),portrait,el('span','dorm-pilot-state',assigned?'已配属 · '+unitData(this.base.data,assigned).unit.name:p.stored?'待领取':'待命'),el('span','dorm-pilot-progress','LV '+p.level+' · '+(p.type==='PMC'?'可用属性点 '+remainingPoints(p):'ACE')));grid.append(card);}
   for(let i=Math.min(10,list.length-this.page*10);i<10;i++)grid.append(el('div','dorm-pilot-card empty','—'));
  };
  search.oninput=()=>{this.query=search.value;this.page=0;render();};filter.onchange=()=>{this.faction=filter.value;this.page=0;render();};sort.onchange=()=>{this.sort=sort.value;render();};render();
 }
 reward(p){
  const d=this.modal('领取驾驶员'),row=el('div','pilot-choice-row');row.append(image(p.portrait),el('span','',p.name+' · '+(p.rewardSource||'活动 / 任务奖励')),btn('领取',()=>{claimPilotReward(this.profile,p.id);this.refresh();d.close();}));d.append(row);d.showModal();
 }
 editPilot(original){
  const fresh=!original,draft=original?structuredClone(original):normalizePilot({id:crypto.randomUUID(),name:'PMC驾驶员',portrait:PILOT_CATALOG.portraits[0].icon});
  const d=this.modal(fresh?'新增PMC驾驶员':'驾驶员管理'),form=el('form','pilot-editor'),identity=el('div','pilot-editor-identity'),avatar=image(draft.portrait,'pilot-detail-portrait'),name=el('input'),portraits=el('select'),points=el('p','pilot-points'),stats=el('div','pilot-stat-grid'),actions=el('div','pilot-editor-actions');name.value=draft.name;name.maxLength=24;name.required=true;name.setAttribute('aria-label','驾驶员名称');
  portraits.setAttribute('aria-label','驾驶员头像');for(const p of PILOT_CATALOG.portraits)portraits.add(new Option(p.name,p.icon));portraits.value=draft.portrait;portraits.disabled=draft.type==='ACE';portraits.onchange=()=>{draft.portrait=portraits.value;draft.faction=PILOT_CATALOG.portraits.find(p=>p.icon===draft.portrait)?.faction||'PMC';avatar.src=assetUrl(draft.portrait);};
  const upload=el('input');upload.type='file';upload.accept='image/png,image/jpeg,image/webp';upload.setAttribute('aria-label','上传头像');upload.disabled=draft.type==='ACE';upload.onchange=()=>{const f=upload.files[0];if(!f||!/^image\/(png|jpeg|webp)$/.test(f.type)||f.size>2097152)return;const reader=new FileReader();reader.onload=()=>{draft.portrait=reader.result;avatar.src=reader.result;};reader.readAsDataURL(f);};
  identity.append(avatar,name,portraits,upload);form.append(identity,points,stats,actions);
  const render=()=>{points.textContent='LV '+draft.level+' · '+(draft.type==='PMC'?'可用属性点 '+remainingPoints(draft):'ACE');stats.replaceChildren();for(const [key,label]of Object.entries(STAT_LABELS)){const row=el('div','pilot-stat-row');row.append(el('span','',label),el('strong','',draft.stats[key]));for(const amount of [1,5]){const b=btn('+'+amount,()=>{draft.stats[key]+=amount;render();});b.dataset.stat=key;b.dataset.amount=amount;b.disabled=draft.type==='ACE'||remainingPoints(draft)<amount||draft.stats[key]+amount>statCap(draft);row.append(b);}stats.append(row);}};
  const save=btn(fresh?'创建':'保存',()=>{});save.type='submit';save.id='savePilot';actions.append(save,btn('取消',()=>d.close()));const reset=btn('重置属性点',()=>{draft.stats={...BASE_STATS};render();});reset.disabled=draft.type==='ACE';actions.append(reset);
  if(original){let confirm=false;const remove=btn('解雇',()=>{if(!confirm){confirm=true;remove.textContent='确认解雇';return;}this.profile.pilots=this.profile.pilots.filter(p=>p.id!==original.id);for(const [unit,a]of Object.entries(this.profile.unitPilots))if(a.pilotId===original.id)delete this.profile.unitPilots[unit];this.refresh();d.close();});actions.append(remove);}
  form.onsubmit=e=>{e.preventDefault();if(!name.value.trim())return;draft.name=name.value.trim();const clean=normalizePilot(draft);if(original)this.profile.pilots=this.profile.pilots.map(p=>p.id===clean.id?clean:p);else this.profile.pilots.push(clean);this.refresh();d.close();};d.append(form);render();d.showModal();name.focus();
 }
 recruit(){
  const d=this.modal('招募ACE驾驶员'),search=el('input'),grid=el('div','pilot-choice-list');search.type='search';search.placeholder='搜索姓名 / 阵营';d.append(search,grid);
  const render=()=>{grid.replaceChildren();for(const ace of PILOT_CATALOG.aces.filter(p=>(p.name+' '+p.faction).toLocaleLowerCase().includes(search.value.toLocaleLowerCase()))){const owned=this.profile.pilots.some(p=>p.aceId===ace.id),row=el('div','pilot-choice-row'),b=btn(owned?'已招募':'招募',()=>{this.profile.pilots.push(normalizePilot({id:crypto.randomUUID(),name:ace.name,aceId:ace.id}));this.kind='ACE';this.stored=false;this.query='';this.faction='';this.refresh();render();});b.disabled=owned;row.append(image(ace.icon),el('span','',ace.name+' · '+ace.faction+' / '+ace.era),b);grid.append(row);}};search.oninput=render;render();d.showModal();
 }
 assign(unit){
  this.initialize();const d=this.modal('配属 · '+unitData(this.base.data,unit).unit.name),search=el('input'),grid=el('div','pilot-choice-list');search.placeholder='搜索驾驶员';search.type='search';const finish=id=>{assignPilot(this.profile,unit,id);this.refresh();d.close();};d.append(search,btn('解除配属',()=>finish(null)),grid);
  const render=()=>{grid.replaceChildren();for(const p of this.profile.pilots.filter(p=>!p.stored&&p.name.toLocaleLowerCase().includes(search.value.toLocaleLowerCase()))){const row=el('div','pilot-choice-row'),assigned=this.assigned(p),b=btn(assigned===unit?'已配属':'配属',()=>finish(p.id));b.disabled=assigned===unit;row.append(image(p.portrait),el('span','',p.name+(assigned?' · '+unitData(this.base.data,assigned).unit.name:'')),b);grid.append(row);}if(!grid.children.length)grid.append(el('p','inventory-empty','暂无可配属驾驶员'));};search.oninput=render;render();d.showModal();
 }
 warehouse(){
  const root=document.getElementById('itemStorageContent');root.replaceChildren();const tabs=el('div','inventory-page-tabs'),summary=el('span','inventory-summary'),body=el('div','item-storage-body'),list=el('div','item-storage-list'),grid=el('div','item-storage-grid'),detail=el('aside','item-storage-detail'),labels={parts:'零件',items:'道具',materials:'材料'};
  for(const [key,name]of Object.entries(labels)){const b=btn(name,()=>{this.category=key;this.warehouse();});b.dataset.category=key;b.setAttribute('aria-pressed',String(this.category===key));tabs.append(b);}tabs.append(summary);list.append(grid);body.append(list,detail);root.append(tabs,body);
  const items=this.profile.storageItems.filter(i=>i.category===this.category);summary.textContent='种类 '+items.length+' · 持有 '+items.reduce((n,i)=>n+i.count,0);
  const show=item=>{detail.replaceChildren(el('h3','',item?.name||labels[this.category]));if(item)detail.append(el('p','',item.description),el('p','','持有 ×'+item.count));else detail.append(el('p','inventory-empty','暂无持有的'+labels[this.category]));for(const b of grid.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.item===item?.id));};
  for(const item of items){const b=btn('',()=>show(item),'item-storage-slot');b.dataset.item=item.id;b.append(item.icon?image(item.icon):el('span','item-symbol','◇'),el('strong','',item.name),el('span','item-count','×'+item.count));grid.append(b);}for(let i=items.length;i<Math.max(24,Math.ceil(items.length/6)*6);i++)grid.append(el('div','item-storage-slot empty'));show(items[0]);
 }
}
