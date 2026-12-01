import {FACTION_GROUPS,FACTION_NAMES} from './faction-rules.js';
export function installFactionFilter(select,tags){
 const value=select.value,available=new Set(tags);select.replaceChildren(new Option('全部阵营',''));
 for(const [group,members]of Object.entries(FACTION_GROUPS)){
  select.add(new Option(group==='order'?'守序':'反抗',group));for(const key of members)if(available.has(key))select.add(new Option(FACTION_NAMES[key],key));
 }
 for(const key of ['ORB','PMC'])if(available.has(key))select.add(new Option(FACTION_NAMES[key],key));select.value=value;
 const host=document.createElement('details');host.className='faction-picker';const summary=document.createElement('summary'),list=document.createElement('div');list.className='faction-options';list.setAttribute('role','group');list.setAttribute('aria-label','阵营');
 select.before(host);host.append(summary,list,select);select.hidden=true;
 const labels=new Map([...select.options].map(o=>[o.value,o.textContent]));
 const update=()=>{summary.textContent=labels.get(select.value)||'全部阵营';for(const b of list.children)b.setAttribute('aria-pressed',String(b.dataset.faction===select.value));};
 for(const option of select.options){const b=document.createElement('button');b.type='button';b.dataset.faction=option.value;b.textContent=option.textContent;b.className=FACTION_GROUPS[option.value]?'faction-group '+option.value:option.value?'faction-child':'';b.onclick=()=>{select.value=option.value;update();host.open=false;select.dispatchEvent(new Event('change',{bubbles:true}));summary.focus();};list.append(b);}
 select.addEventListener('change',update);host.addEventListener('keydown',e=>{if(e.key==='Escape'){host.open=false;summary.focus();}});host.addEventListener('focusout',e=>{if(e.relatedTarget&&!host.contains(e.relatedTarget))host.open=false;});update();return host;
}
