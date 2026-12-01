import {assetUrl} from './assets.js';
export function weaponGroup(e){const w=e.weapon;if(w.counter?.active)return '格斗反击';if(w.category==='shield')return '盾牌';if(w.placeholder)return '空武器';if(w.parameters?.kind==='grenade'||w.category==='grenade'||/^Common_Grenade_/.test(w.id))return '手雷';if(w.type==='melee')return /^CloseCombat|^Common_Cqb/.test(e.id||w.id)?'近身格斗（徒手）':/TwoHanded/.test(e.id||w.id)?'双手持握格斗':/Double/.test(e.id||w.id)?'双持格斗':/Thrust|Dash/.test(e.id||w.id)?'突刺 / 突进格斗':'近身格斗';if(e.mountType==='fixed'&&/Arm|Wrist|Hand|Finger/.test(w.sourceName||w.id))return '腕部武器';return ({beam_rifle:'光束步枪',beam_gun:'光束枪／喷枪',he_machine_gun:'高爆弹机枪',machine_gun:'机枪',bazooka:'火箭筒',cannon:'加农炮',missile:'导弹',mortar:'迫击炮',sniper:'狙击枪',shell_shotgun:'实弹霰弹枪',beam_shotgun:'光束霰弹枪'})[w.category]||'其他';}
export function openWeaponPicker(entries,onselect,title='选择武器'){
 const d=document.createElement('dialog');d.className='editor-dialog editor-weapon-picker';const h=document.createElement('h3');h.textContent=title;
 const controls=document.createElement('div');controls.className='weapon-picker-filters';const search=document.createElement('input');search.placeholder='搜索名称 / ID / 动作';search.type='search';
 const category=document.createElement('select'),mount=document.createElement('select'),level=document.createElement('select');
 for(const text of ['全部类型',...new Set(entries.map(([,e])=>weaponGroup(e)))])category.add(new Option(text,text));
 for(const[text,value]of [['全部安装位置',''],['手持','handheld'],['固定武装','fixed'],['行动','action']])mount.add(new Option(text,value));
 for(const v of ['',...new Set(entries.map(([,e])=>e.weapon.level||1))])level.add(new Option(v?'Lv'+v:'全部等级',v));controls.append(search,category,mount,level);
 const list=document.createElement('div');list.className='editor-library';const count=document.createElement('p');
 const render=()=>{list.replaceChildren();for(const[key,e]of entries){if(category.value!=='全部类型'&&category.value!==weaponGroup(e)||mount.value&&mount.value!==e.mountType||level.value&&Number(level.value)!==(e.weapon.level||1)||!`${e.name} ${e.weapon.name} ${key} ${e.weapon.template}`.toLowerCase().includes(search.value.toLowerCase()))continue;
 const b=document.createElement('button');b.dataset.weaponKey=key;const img=document.createElement('img');if(e.weapon.icon)img.src=assetUrl(e.weapon.icon);else img.hidden=true;img.alt='';const label=document.createElement('span');label.textContent=e.name+' · '+key;b.append(img,label);b.onclick=()=>{onselect(key,e);d.close();};list.append(b);}count.textContent=`${list.children.length} 件武器`;};
 for(const c of [search,category,mount,level])c.oninput=render;
 const close=document.createElement('button');close.textContent='取消';close.onclick=()=>d.close();d.append(h,controls,count,list,close);d.onclose=()=>d.remove();document.body.append(d);render();d.showModal();return d;
}
