import {signedModifier,normalizeEquipmentPenalties} from './equipment-penalties.js';
export const shieldName=s=>{if(!s)return '空盾牌槽';if(s.name&&!/^(EF|ZN|Common)_/.test(s.name))return s.name;const id=s.id||s.name||'';const family=/LaterStandard/.test(id)?'后期标准型盾牌':/EarlyStandard/.test(id)?'前期标准型盾牌':/Standard/.test(id)?'标准型盾牌':/Large/.test(id)?'大型盾牌':'盾牌';const color={Red:'红色',Blue:'蓝色',Green:'绿色',Yellow:'黄色',White:'白色'}[id.split('_').find(x=>['Red','Blue','Green','Yellow','White'].includes(x))];return family+(color?' · '+color:'');};
export function shieldStats(s){const rows=[['类型','盾牌'],['耐久',s?.hp||0],['COST 增加量',s?.costIncrement||0],['推进速度修正',signedModifier(s?.boostSpeedPenalty)],['普通 / 推进转向修正',signedModifier(s?.turnSpeedPenalty)+'°/秒']];if(!s)return rows;const names={shell:'实弹',beam:'光束',melee:'格斗',dp:'DP',sp:'特殊'};for(const [key,d]of Object.entries(s.defenses||{})){rows.push([(names[key]||key)+'抗性',(d.percent||0)+'%']);rows.push([(names[key]||key)+'固定减伤',d.flat||0]);}if(s.hitbox){rows.push(['判定框宽度',s.hitbox.width],['判定框长度',s.hitbox.length]);}return rows;}
export function statGrid(rows){const grid=document.createElement('dl');grid.className='weapon-stat-grid';for(const [label,value]of rows){const row=document.createElement('div'),dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value??'—';row.append(dt,dd);grid.append(row);}return grid;}

export function shieldStatGrid(shield,editable=false){
 if(shield)normalizeEquipmentPenalties(shield);
 const rows=shieldStats(shield),grid=statGrid(rows);if(!editable||!shield)return grid;
 const paths=['', 'hp','costIncrement','boostSpeedPenalty','turnSpeedPenalty'];
 for(const key of Object.keys(shield.defenses||{}))paths.push('defenses.'+key+'.percent','defenses.'+key+'.flat');
 if(shield.hitbox)paths.push('hitbox.width','hitbox.length');
 for(const [i,row]of [...grid.children].entries()){
  const path=paths[i];if(!path)continue;const parts=path.split('.'),key=parts.pop();let target=shield;for(const part of parts)target=target[part];
  const input=document.createElement('input');input.type='number';if(!['boostSpeedPenalty','turnSpeedPenalty'].includes(path))input.min=path.startsWith('hitbox.')?'0.01':'0';input.step='any';input.value=target[key]??0;input.dataset.path=path;input.setAttribute('aria-label',rows[i][0]);input.className='shield-inline-value';
  input.oninput=()=>{if(input.checkValidity()&&Number.isFinite(input.valueAsNumber))target[key]=input.valueAsNumber;};
  const dd=row.querySelector('dd');dd.replaceChildren(input);if(path.endsWith('.percent'))dd.append('%');else if(path==='turnSpeedPenalty')dd.append('°/秒');
 }
 return grid;
}
export function editShieldName(heading,shield){const input=document.createElement('input');input.value=shieldName(shield);input.dataset.path='name';input.setAttribute('aria-label','盾牌名称');input.className='shield-inline-name';input.oninput=()=>shield.name=input.value;heading.replaceChildren(input);}
