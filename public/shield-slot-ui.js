import {bindingAvailable,bindingLabel} from './equipment-bindings.js';
import {renderBindingEditor} from './equipment-binding-editor.js';
import {shieldName,shieldStatGrid,editShieldName} from './armament-info.js';
import {unitData} from './catalog.js';
import {loadoutSpec,replaceShield} from './weapon-loadout.js';
import {assetUrl} from './assets.js';
import {openWeaponPicker} from './editor-weapon-picker.js';
import {shieldEntries} from './shield-equipment.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
export function mountShieldSlot(base,editor=null){
 const raw=unitData(base.data,base.profile.unit),spec=loadoutSpec(raw,base.profile.kit);if(!spec&&!editor)return;
 const c=editor?.config,library=editor?Object.fromEntries(Object.entries(editor.library||raw.shieldLibrary||{}).map(([id,s])=>[id,{...raw.shieldLibrary?.[id],...s}])):raw.shieldLibrary||{};
 const selected=editor?(Object.hasOwn(c,'defaultShield')?c.defaultShield:c.shieldId||null):spec.shield;
 const candidates=editor?(c.shieldCandidates||[c.shieldId].filter(Boolean)):raw.shieldEquipment?.candidates||[];
 const card=el('button',null,'armament-card shield-slot');card.dataset.kind='weapons';card.dataset.weaponKey='shield';card.dataset.slotLabel='SHIELD';if(!editor&&!bindingAvailable(raw,selected,spec,true)){card.style.opacity='.4';card.title='缺少绑定装备：'+bindingLabel(raw,selected,true);}
 const image=el('img',null,'armament-icon');if(library[selected]?.art)image.src=assetUrl(library[selected].art);else image.hidden=true;
 card.append(image,el('h3',shieldName(library[selected])),el('p',selected?'耐久 '+(library[selected]?.hp||0)+' · COST +'+(library[selected]?.costIncrement||0):'类型：盾牌 · 独立装备槽'),el('b','盾牌','armament-slot'));
 const host=document.getElementById('weaponDetailsBody'),panel=el('div',null,'editor-detail-panels shield-detail-panels');panel.hidden=true;
 if(editor)host.append(panel);
 const show=()=>{
  base.selectedWeaponLabel='SHIELD';if(editor){base.editorWeaponKey='shield';for(const node of host.children)node.hidden=node!==panel;}else host.replaceChildren(panel);
  panel.hidden=false;panel.replaceChildren();for(const node of document.querySelectorAll('#armamentList .armament-card'))node.classList.toggle('selected',node===card);
  const effect=el('section',null,'weapon-effect-panel'),replacements=el('section',null,'weapon-replacement-panel');panel.append(effect,replacements);
  const shield=library[selected],art=el('div',null,'weapon-detail-art');if(shield?.art){const img=el('img');img.src=assetUrl(shield.art);art.append(img);}effect.append(art,el('h3',shield?shieldName(shield):'不装备盾牌'));
  const editable=editor&&selected?editor.library[selected]:null;effect.append(shieldStatGrid(editable||shield,!!editable));if(editable)editShieldName(effect.querySelector('h3'),editable);
  if(editor&&editable)renderBindingEditor(editable,{weapons:editor.weapons,shields:editor.library},effect,'shield:'+selected);
  else if(shield)effect.append(el('p','绑定装备：'+bindingLabel(raw,selected,true)));
  if(editor&&editable){
   const builtins=el('section',null,'shield-builtins');builtins.append(el('h3','盾牌自带武装 / 槽位分配'));
   for(const key of editable.weapons||[]){const row=el('div',null,'shield-weapon-binding'),entry=editor.weapons[key];row.append(el('span',entry?.name||key));const select=el('select');select.dataset.shieldWeapon=key;select.add(new Option('不分配槽位',''));for(const role of ['primary','secondary'])for(let order=1;order<=(role==='primary'?5:3);order++){if(role==='secondary'&&!entry?.weapon.projectile&&!entry?.weapon.actionWeapon)continue;select.add(new Option((role==='primary'?'主武器 ':'副武器 ')+order,role+':'+order));}const binding=(c.shieldWeaponSlots||[]).find(b=>b.shield===selected&&b.key===key&&!!b.transformed===editor.transformed);select.value=binding?binding.role+':'+binding.order:'';select.onchange=()=>{c.shieldWeaponSlots=(c.shieldWeaponSlots||[]).filter(b=>!(b.shield===selected&&b.key===key&&!!b.transformed===editor.transformed));if(select.value){const [role,order]=select.value.split(':');c.shieldWeaponSlots.push({shield:selected,key,role,order:Number(order),transformed:editor.transformed});}};row.append(select);builtins.append(row);}
   const add=el('button','+ 添加自带武装');add.onclick=()=>openWeaponPicker(Object.entries(editor.weapons).filter(([key,e])=>!e.weapon.disabled&&!e.weapon.placeholder&&!(editable.weapons||[]).includes(key)),key=>{editable.weapons=[...(editable.weapons||[]),key];const w=editor.weapons[key].weapon;w.boundEquipment=[...new Set([...(w.boundEquipment||[]),'shield:'+selected])];show();},'选择盾牌自带武装');builtins.append(add);effect.append(builtins);
  }
  replacements.append(el('h3','可替换盾牌'));const list=el('div',null,'weapon-replacement-list');replacements.append(list);
  for(const id of [...new Set([null,selected,...candidates])]){
   const button=el(editor?'div':'button',null,'replacement-weapon');button.dataset.shieldKey=id||'';const s=library[id];
   if(s?.art){const img=el('img');img.src=assetUrl(s.art);button.append(img);}button.append(el('strong',s?shieldName(s):'不装备盾牌'),el('small',s?`耐久 ${s.hp}`:'空槽'),el('b',id===selected?'装备中':'选择'));if(!editor){const locked=!bindingAvailable(raw,id,{...spec,shield:id},true);button.disabled=id===selected||locked;if(locked){button.style.opacity='.4';button.title='需要：'+bindingLabel(raw,id,true);button.querySelector('b').textContent='缺少绑定装备';}}else {button.tabIndex=0;button.setAttribute('role','button');button.setAttribute('aria-pressed',String(id===selected));}
   button.onclick=()=>{if(id===selected)return;if(editor){c.defaultShield=id;base.editorWeaponKey='shield';base.customize();}else{base.setUnitKit(raw.unit.id,replaceShield(raw,base.profile.kit,id),base.customizeSlot);base.customize();base.storage();}};button.onkeydown=e=>{if(e.target===button&&(e.key==='Enter'||e.key===' ')){e.preventDefault();button.click();}};list.append(button);
   if(editor&&id&&id!==selected){const remove=el('button','移除候选');remove.className='remove-replacement';remove.onclick=e=>{e.stopPropagation();c.shieldCandidates=candidates.filter(k=>k!==id);base.customize();};button.append(remove);}
  }
  if(editor){const add=el('button','+ 添加可替换盾牌','add-replacement');add.onclick=()=>openWeaponPicker(shieldEntries(library).filter(([id])=>!candidates.includes(id)),id=>{c.shieldCandidates=[...new Set([...candidates,id])];base.editorWeaponKey='shield';base.customize();},'选择盾牌');list.append(add);}
 };
 card.onclick=show;const list=document.getElementById('armamentList');if(editor)card.classList.add('editor-shield-slot');list.append(card);
 if(editor?base.editorWeaponKey==='shield':base.selectedWeaponLabel==='SHIELD')show();
}
