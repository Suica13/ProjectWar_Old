
import {equipmentFor,validateEquipment,migrateEquipment} from './editor-model.js';
import {unitData} from './catalog.js';
import {replacementKeys} from './weapon-loadout.js';
const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e;};
export function openPresetEditor(base,armory,apply){
 const unit=armory.units[base.profile.unit],legacy=unit.kits.filter(k=>!k.id.startsWith('__preset_')),model=unitData(base.data,base.profile.unit);
 let player=migrateEquipment(unit.acquisitionPreset||equipmentFor(armory,base.profile.unit,legacy[0].id));
 let ai=structuredClone(unit.aiPresets||legacy.map(k=>({name:k.name||k.id,rows:equipmentFor(armory,base.profile.unit,k.id)})));
 for(const p of ai)p.rows=migrateEquipment(p.rows);
 const dialog=el('dialog',null,'editor-dialog preset-editor');dialog.id='weaponPresetEditor';
 dialog.append(el('h2','玩家默认配置 / AI 武器组'),el('p','玩家入手时使用默认配置，已有玩家装备不变。房间和训练场 AI 从预设组随机抽取；没有 AI 预设组时使用玩家默认配置。'));
 const body=el('div',null,'preset-groups'),error=el('p',null,'preset-error');
 const group=(name,rows,index)=>{
 const panel=el('section',null,'default-equipment-card'),head=el('div',null,'preset-heading');
 if(index<0)head.append(el('h3',name));else{const input=el('input');input.value=name;input.setAttribute('aria-label','AI 预设名称');input.oninput=()=>ai[index].name=input.value;const remove=el('button','删除组');remove.onclick=()=>{ai.splice(index,1);render();};head.append(input,remove);}panel.append(head);
 let mainIndex=0;
 for(const row of rows){const label=el('label',row.role==='primary'?'主武器 '+row.order:row.role==='secondary'?'副武器 '+row.order:'行动');
 if(row.role==='primary'){const select=el('select');select.dataset.preset=index<0?'player':'ai-'+index;select.dataset.order=row.order;
 const keys=replacementKeys(model,row.key,mainIndex++);for(const key of [...new Set([row.key,...keys])]){const w=armory.weapons[key]?.weapon;if(!w)continue;const option=new Option(w.name+' · COST +'+(w.costIncrement||0),key);option.disabled=rows.some(r=>r!==row&&r.key===key);select.add(option);}select.value=row.key;select.onchange=()=>{row.key=select.value;render();};label.append(select);
 }else label.append(el('span',armory.weapons[row.key]?.weapon.name||row.key));panel.append(label);
 }
 return panel;
 };
 const render=()=>{body.replaceChildren(group('玩家入手默认',player,-1));ai.forEach((p,i)=>body.append(group(p.name,p.rows,i)));};
 const add=el('button','+ 新增 AI 武器组');add.id='addAIPreset';add.onclick=()=>{ai.push({name:'AI 武器组 '+(ai.length+1),rows:structuredClone(player)});render();};
 const confirm=el('button','应用到编辑草稿');confirm.id='applyWeaponPresets';confirm.onclick=()=>{try{validateEquipment(armory,base.profile.unit,player);for(const p of ai)validateEquipment(armory,base.profile.unit,p.rows);unit.acquisitionPreset=structuredClone(player);unit.aiPresets=structuredClone(ai);unit.kitEquipment??={};for(const key of Object.keys(unit.kitEquipment))if(key.startsWith("__preset_"))delete unit.kitEquipment[key];unit.kitEquipment.__preset_player=structuredClone(player);ai.forEach((p,i)=>unit.kitEquipment["__preset_ai_"+i]=structuredClone(p.rows));apply();dialog.close();}catch(e){error.textContent=e.message;}};
 const cancel=el('button','取消');cancel.onclick=()=>dialog.close();dialog.append(body,add,error,confirm,cancel);dialog.onclose=()=>dialog.remove();document.body.append(dialog);render();dialog.showModal();
}
