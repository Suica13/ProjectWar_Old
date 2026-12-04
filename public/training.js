import {loadoutSpec,replacementKeys,replaceMainWeapon} from './weapon-loadout.js';
import {unitData,UNIT_IDS} from './catalog.js';
export {TrainingWorld} from './training-world.js';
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
  apply.id='trainingSwitch';apply.onclick=async()=>{await world.switchPlayer(unit.value,selectedKit);if(this.world()!==world)return;this.onSwitch();this.close();};player.append(el('h3','自机'),unit,kit,apply);d.append(player);if(this.onEdit){const edit=el('button','\u7f16\u8f91\u5355\u4f4d\u914d\u7f6e');edit.id='trainingEditPlayer';edit.onclick=()=>this.onEdit(me.id);player.append(edit);}
  const enemies=el('section'),enemy=selector('trainingEnemyUnit'),active=el('input'),label=el('label'),spawn=el('button','生成敌方 AI');active.type='checkbox';active.id='trainingSpawnActive';label.append(active,document.createTextNode('生成后活动'));enemy.value=UNIT_IDS.includes('RGM_79')?'RGM_79':world.data.unit.id;spawn.id='trainingSpawn';
  const location=el('select');location.id='trainingSpawnLocation';location.add(new Option('\u81ea\u673a\u9644\u8fd1',''));for(const p of world.spawnPoints())location.add(new Option(p.label,p.id));enemies.append(location);
  spawn.onclick=async()=>{await world.spawnEnemy(enemy.value,active.checked,location.value);if(this.world()===world&&d.open)renderRows();};enemies.append(el('h3','敌方单位'),enemy,label,spawn);
  const all=el('button','全部活动'),stop=el('button','全部停止');all.id='trainingActivateAll';stop.id='trainingStopAll';
  const toggleAll=async value=>{await world.setAllActive(value);if(this.world()===world&&d.open)renderRows();};all.onclick=()=>toggleAll(true);stop.onclick=()=>toggleAll(false);enemies.append(all,stop);d.append(enemies);
  const rows=el('div');rows.className='training-enemies';d.append(rows);
  const renderRows=()=>{rows.replaceChildren();for(const a of world.actors.values())if(a.id!==world.playerId){const row=el('div'),check=el('input'),label=el('label'),remove=el('button','移除');row.dataset.actor=a.id;check.type='checkbox';check.checked=a.trainingActive;label.append(check,document.createTextNode('活动'));check.onchange=()=>world.setActive(a.id,check.checked);remove.onclick=async()=>{await world.removeEnemy(a.id);if(this.world()===world&&d.open)renderRows();};const edit=el('button','\u914d\u7f6e');edit.className='training-edit-enemy';edit.onclick=()=>this.onEdit?.(a.id);row.append(el('span',a.name),label);if(this.onEdit)row.append(edit);row.append(remove);rows.append(row);}};renderRows();
 }
}
