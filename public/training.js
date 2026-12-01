import {loadoutSpec,replacementKeys,replaceMainWeapon} from './weapon-loadout.js';
import {World,cleanInput} from './simulation.js';
import {unitData,UNIT_IDS} from './catalog.js';
import {mapBases} from './deployment-points.js';
import {deathTransitionState} from './death-transition.js';
import {effectDuration,eventEffects} from './effects.js';
import {circleHitsMap} from './battle-map.js';
export class TrainingWorld extends World{
 constructor(data,playerId,loadout,name){
  super(data,false,data.battleMap);this.training=true;this.serial=0;this.playerId=playerId;
  this.match.phase='active';this.match.training=true;
  const a=this.add(playerId,false,null,null,loadout.unit);this.equip(a,loadout);a.name=name;a.team=0;a.elevation=0;
  a.angle=0;this.home={x:a.x,y:a.y};
  this.initialTargets=false;this.awaitDeployment(a);
 }
 finishMatch(){} // No intro or result sequence; first sortie is explicitly confirmed.
 deploy(id,loadout,spawnId){
  if(!super.deploy(id,loadout,spawnId))return false;
  const a=this.actors.get(id);Object.assign(a,{elevation:0,entryActive:false,entryStartedAt:null,entryAnimationStart:null,entryLandedAt:null,entryOffsetX:0,entryOffsetY:0,boosting:false,moving:false});
  if(id===this.playerId){this.home={x:a.x,y:a.y};if(!this.initialTargets){this.initialTargets=true;for(let n=0;n<3;n++)this.spawnEnemy(UNIT_IDS.includes('RGM_79')?'RGM_79':this.data.unit.id,false);}}
  return true;
 }
 spawnPoints(){return [...mapBases(this.map).map(p=>({...p,label:`${p.owner===0?"A":"B"} \u961f \u57fa\u5730 ${p.number}`})),...this.points.map((p,i)=>({...p,label:`\u636e\u70b9 ${p.number??p.name??i+1}`}))];}
 position(spawnId){
  const a=this.spawnPoints().find(p=>p.id===spawnId)||this.actors.get(this.playerId)||this.home;
  for(let n=0;n<240;n++){const angle=(n%24)*Math.PI/12,dist=(spawnId?0:280)+Math.floor(n/24)*90,x=a.x+Math.cos(angle)*dist,y=a.y+Math.sin(angle)*dist;
   if(x>50&&y>50&&x<this.width-50&&y<this.height-50&&!circleHitsMap(this.map,x,y,42)&&[...this.actors.values()].every(b=>Math.hypot(b.x-x,b.y-y)>100))return{x,y};}
  return{x:this.home.x,y:this.home.y+160};
 }
 replace(id,loadout){
  const old=this.actors.get(id);if(!old)return;
  const {x,y,angle,team,name}=old,active=!!old.trainingActive;
  this.projectiles=this.projectiles.filter(p=>p.owner!==id);
  this.equip(old,loadout);Object.assign(old,{x,y,spawnX:x,spawnY:y,angle,team,name,elevation:0,entryActive:false,entryStartedAt:null,entryLandedAt:null,trainingActive:active,bot:id!==this.playerId&&active});
  return old;
 }
 applyConfiguration(){
  this.projectiles=[];this.events=[];
  for(const a of [...this.actors.values()]){this.replace(a.id,{unit:a.unitId,kit:a.kit});a.input=cleanInput({slot:a.slot,aim:a.angle});a.lock=null;a.aiPath=[];a.aiPathAt=0;}
 }
 switchPlayer(unit,kit){return this.replace(this.playerId,{unit,kit});}
 spawnEnemy(unit,active=false,spawnId=null){
  if(!UNIT_IDS.includes(unit))throw Error('Unknown training unit');
  if(this.actors.size>=31)return null;
  const p=this.position(spawnId),id='training-enemy-'+(++this.serial),a=this.add(id,active,p.x,p.y,unit);
  const groups=unitData(this.data,unit).unit.aiWeaponKits;const kit=groups?.length?groups[Math.floor(Math.random()*groups.length)]:undefined;this.equip(a,{unit,kit});Object.assign(a,{team:1,name:unitData(this.data,unit).unit.name+' '+this.serial,trainingActive:active,bot:active,elevation:0,angle:Math.PI});
  a.input=cleanInput({slot:a.slot,aim:a.angle});
  return a;
 }
 setActive(id,active){const a=this.actors.get(id);if(!a||id===this.playerId)return;a.trainingActive=!!active;a.bot=!!active;a.input=cleanInput({slot:a.slot,aim:a.angle});a.lock=null;a.vx=a.vy=a.moveVX=a.moveVY=0;a.attack=null;a.secondaryRemaining=0;a.primaryRemaining=0;a.firePressPending=false;}
 deathFinished(a){
  if(!a.exploded)return false;
  const event={type:'destroy',unitId:a.unitId,elevation:a.elevation,immediate:true};
  const duration=Math.max(0,...eventEffects(this.data,event).map(id=>this.data.effects[id]?effectDuration(this.data.effects[id]):0));
  return this.time>=a.explosionAt+duration&&(a.id!==this.playerId||deathTransitionState(this.data,a,this.time)?.finished!==false);
 }
 step(dt){
  this.match.remaining=600;
  // Prevent the regular bot respawn path while death effects finish.
  for(const a of this.actors.values())if(a.hp<=0&&a.deathPending)a.dead=Math.max(a.dead,1);
  super.step(dt);
  for(const a of [...this.actors.values()])if(a.hp<=0&&a.deathPending){
   a.unitReadyAt={};
   if(this.deathFinished(a)){
    if(a.id===this.playerId)a.dead=0;
    else this.actors.delete(a.id);
   }
  }
 }

}
const el=(tag,text)=>{const e=document.createElement(tag);if(text)e.textContent=text;return e;};
export class TrainingPanel{
 constructor(host,getWorld,onSwitch,onClose,onEdit){
  this.world=getWorld;this.onSwitch=onSwitch;this.onEdit=onEdit;
  this.dialog=el('dialog');this.dialog.id='trainingPanel';this.dialog.className='training-panel';host.append(this.dialog);
  this.dialog.addEventListener('close',onClose);
 }
 close(){if(this.dialog.open)this.dialog.close();}
 toggle(){if(this.dialog.open){this.close();return;}this.render();this.dialog.showModal();}
 render(){
  const world=this.world();if(!world)return;const d=this.dialog;d.replaceChildren();
  const title=el('div'),close=el('button','\u5173\u95ed');title.className='training-title';title.append(el('h2','训练场'),close);close.onclick=()=>this.close();d.append(title);
  const models=UNIT_IDS.map(id=>unitData(world.data,id).unit).sort((a,b)=>Number(!!a.wip)-Number(!!b.wip)||a.name.localeCompare(b.name,'zh-CN'));
  const selector=(id)=>{const select=el('select');select.id=id;for(const u of models)select.add(new Option(u.name+' · '+u.id+(u.wip?' [开发中]':''),u.id));return select;};
  const player=el('section'),unit=selector('trainingPlayerUnit'),kit=el('div'),apply=el('button','切换自机 / 补满状态');kit.id='trainingPlayerKit';
  const me=world.actors.get(world.playerId);unit.value=me.unitId;
  let selectedKit=me.kit;
  const kits=()=>{kit.replaceChildren();const model=unitData(world.data,unit.value),spec=loadoutSpec(model,selectedKit);if(!spec)return;spec.keys.forEach((key,index)=>{const label=el('label',`主武器 ${index+1}`),select=el('select');for(const option of replacementKeys(model,spec.defaults.main[index],index,spec.defaults.mainOrders?.[index])){const entry=model.loadoutLibrary[option];const o=new Option(`${entry.weapon.name} · 费用 +${entry.weapon.costIncrement||0}`,option);o.disabled=spec.keys.includes(option)&&key!==option;select.add(o);}select.value=key;select.onchange=()=>{selectedKit=replaceMainWeapon(model,selectedKit,index,select.value);kits();};label.append(select);kit.append(label);});};unit.onchange=()=>{selectedKit=(unitData(world.data,unit.value).unit.defaultWeaponKit||unitData(world.data,unit.value).unit.weaponKits[0].id);kits();};kits();
  apply.id='trainingSwitch';apply.onclick=()=>{world.switchPlayer(unit.value,selectedKit);this.onSwitch();this.close();};player.append(el('h3','自机'),unit,kit,apply);d.append(player);if(this.onEdit){const edit=el('button','\u7f16\u8f91\u5355\u4f4d\u914d\u7f6e');edit.id='trainingEditPlayer';edit.onclick=()=>this.onEdit(me.id);player.append(edit);}
  const enemies=el('section'),enemy=selector('trainingEnemyUnit'),active=el('input'),label=el('label'),spawn=el('button','生成敌方 AI');active.type='checkbox';active.id='trainingSpawnActive';label.append(active,document.createTextNode('生成后活动'));enemy.value=UNIT_IDS.includes('RGM_79')?'RGM_79':world.data.unit.id;spawn.id='trainingSpawn';
  const location=el('select');location.id='trainingSpawnLocation';location.add(new Option('\u81ea\u673a\u9644\u8fd1',''));for(const p of world.spawnPoints())location.add(new Option(p.label,p.id));enemies.append(location);
  spawn.onclick=()=>{world.spawnEnemy(enemy.value,active.checked,location.value);renderRows();};enemies.append(el('h3','敌方单位'),enemy,label,spawn);
  const all=el('button','全部活动'),stop=el('button','全部停止');all.id='trainingActivateAll';stop.id='trainingStopAll';
  const toggleAll=value=>{for(const a of world.actors.values())world.setActive(a.id,value);renderRows();};all.onclick=()=>toggleAll(true);stop.onclick=()=>toggleAll(false);enemies.append(all,stop);d.append(enemies);
  const rows=el('div');rows.className='training-enemies';d.append(rows);
  const renderRows=()=>{rows.replaceChildren();for(const a of world.actors.values())if(a.id!==world.playerId){const row=el('div'),check=el('input'),label=el('label'),remove=el('button','移除');row.dataset.actor=a.id;check.type='checkbox';check.checked=a.trainingActive;label.append(check,document.createTextNode('活动'));check.onchange=()=>world.setActive(a.id,check.checked);remove.onclick=()=>{world.actors.delete(a.id);world.projectiles=world.projectiles.filter(p=>p.owner!==a.id);renderRows();};const edit=el('button','\u914d\u7f6e');edit.className='training-edit-enemy';edit.onclick=()=>this.onEdit?.(a.id);row.append(el('span',a.name),label);if(this.onEdit)row.append(edit);row.append(remove);rows.append(row);}};renderRows();
 }
}
