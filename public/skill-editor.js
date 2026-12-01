import {COMBAT_SKILLS} from './combat-skills.js';
import {assetUrl} from './assets.js';
export function mountSkillEditor(base,config,original){
 const list=document.getElementById('armamentList'),details=document.getElementById('weaponDetailsBody');list.replaceChildren();list.classList.add('skill-editor-list');details.replaceChildren();
 config.attributes.abilities??=structuredClone(original.abilities||[]);
 const abilities=config.attributes.abilities;
 const catalog=[...new Map([...COMBAT_SKILLS,...(original.abilityOptions||original.abilities||[]),...abilities].map(s=>[s.id,s])).values()];
 const element=(tag,text)=>{const e=document.createElement(tag);e.textContent=text||'';return e;};
 const render=()=>mountSkillEditor(base,config,original);
 for(const skill of abilities){const card=element('button',skill.name);card.className='armament-card';card.setAttribute('role','button');card.dataset.skillId=skill.id;
 if(skill.icon){const img=new Image();img.src=assetUrl(skill.icon);img.className='armament-icon';card.prepend(img);}
 card.onclick=()=>{for(const c of list.querySelectorAll('[data-skill-id]'))c.classList.toggle('selected',c===card);const panel=element('section');panel.className='weapon-effect-panel';panel.append(element('h3',skill.name),element('p',skill.description||skill.id));details.replaceChildren(panel);const remove=element('button','\u79fb\u9664\u6280\u80fd');remove.dataset.removeSkill=skill.id;remove.onclick=()=>{abilities.splice(abilities.findIndex(s=>s.id===skill.id),1);render();};panel.append(remove);};list.append(card);}
 const select=element('select');select.id='editorSkillChoice';select.setAttribute('aria-label','\u6dfb\u52a0\u6280\u80fd');
 for(const skill of catalog.filter(s=>!abilities.some(a=>a.id===s.id))){const option=element('option',skill.name);option.value=skill.id;select.append(option);}
 const add=element('button','+ \u6dfb\u52a0\u6280\u80fd');add.id='editorAddSkill';add.disabled=!select.options.length;add.onclick=()=>{const skill=catalog.find(s=>s.id===select.value);if(skill&&!abilities.some(s=>s.id===skill.id)){abilities.push(structuredClone(skill));render();}};
 const controls=element('div');controls.className='skill-editor-add';controls.append(select,add);list.append(controls);list.querySelector('[data-skill-id]')?.click();
}
