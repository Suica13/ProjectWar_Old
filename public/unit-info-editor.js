// Turn the existing information rows into controls without replacing their tabs or layout.
const read=(o,path)=>path.split('.').reduce((v,k)=>v?.[k],o);
const write=(o,path,value)=>{const keys=path.split('.');for(const k of keys.slice(0,-1))o=o[k]??={};o[keys.at(-1)]=value;};
export function mountUnitInfoEditor(config,unit,shields={}){
 const shared=shields[config.shieldId];
 const body=document.querySelector('.unit-info-body'),radar=body.querySelector('.unit-radar');
 const basics=document.createElement('div');basics.className='unit-inline-basics';
 const name=document.createElement('input');name.value=config.attributes.name;name.dataset.unitField='attributes.name';name.oninput=()=>config.attributes.name=name.value;
 const nameLabel=document.createElement('label');nameLabel.textContent='名称';nameLabel.append(name);basics.append(nameLabel);
 const role=document.createElement('select');role.dataset.unitField='attributes.combatRole';role.setAttribute('aria-label','单位属性');for(const[k,v]of [['raid','突击'],['support','支援'],['general','泛用'],['normal','一般']])role.add(new Option(v,k));role.value=config.attributes.combatRole||unit.combatRole||'normal';role.onchange=()=>config.attributes.combatRole=role.value;
 const roleLabel=document.createElement('label');roleLabel.textContent='属性';roleLabel.append(role);basics.append(roleLabel);
 const wip=document.createElement('input');wip.type='checkbox';wip.id='unitWip';wip.checked=!!config.wip;wip.onchange=()=>config.wip=wip.checked;const flag=document.createElement('label');flag.textContent='WIP';flag.append(wip);basics.append(flag);radar.prepend(basics);
 if(shared){const section=document.createElement('details');section.className='shared-shield-editor';section.append(Object.assign(document.createElement('summary'),{textContent:'共享盾牌：'+shared.name}));
 const add=(label,obj,key)=>{const row=document.createElement('label'),input=document.createElement('input');row.textContent=label;input.type='number';input.min=key==='width'||key==='length'?'0.01':'0';input.step='any';input.value=obj[key];input.dataset.shieldField=label;input.oninput=()=>{if(input.checkValidity())obj[key]=input.valueAsNumber;};row.append(input);section.append(row);};
 add('判定框宽度',shared.hitbox,'width');add('判定框长度',shared.hitbox,'length');
 for(const [kind,label]of Object.entries({shell:'实弹',beam:'光束',melee:'格斗',dp:'DP'})){if(!shared.defenses[kind])continue;add(label+'抗性 %',shared.defenses[kind],'percent');add(label+'固定减伤',shared.defenses[kind],'flat');}
 basics.append(section);
 }
 const fields={耐久:'attributes.stats.hp',盾牌:'attributes.shield.hp',EN:'attributes.stats.en','DP 上限':'attributes.duel.dpMax',步行速度:'mobility.moveSpeed',推进速度:'mobility.boostSpeed',COST:'attributes.stats.cost',步行转向:'mobility.moveRotateSpeed',推进转向:'mobility.boostRotateSpeed',推进器容量:'attributes.boostCapacity',推进消耗:'attributes.duel.boostFuelUsePerSecond',推进恢复:'attributes.duel.boostRecoverSpeed',过热恢复:'attributes.duel.boostOverHeatRecoverSpeed'};
 for(const[k,label]of Object.entries({shooting:'射击',melee:'格斗',beam:'光束',shell:'实弹'}))fields[label+'加成']='attributes.attackBonuses.'+k;
 for(const[k,label]of Object.entries({shell:'实弹',beam:'光束',melee:'格斗',dp:'DP',sp:'SP'})){fields[label+'抗性']='attributes.defenses.'+k+'.percent';fields[label+'固定减伤']='attributes.defenses.'+k+'.flat';}
 for(const row of body.querySelectorAll('.custom-performance > div')){
 const label=row.querySelector('span')?.textContent,path=row.dataset.adaptability?'attributes.stats.adaptability.'+row.dataset.adaptability:fields[label],value=row.querySelector('b');if(!path||!value)continue;
 const speed=['mobility.moveSpeed','mobility.boostSpeed'].includes(path),scale=speed?(config.mobility?.worldScale??unit.mobility?.worldScale??240):1;
 const shown=Number.parseFloat(value.textContent)||0,suffix=value.textContent.replace(/^[+-]?[\d.]+/,'');
 const raw=path==='attributes.shield.hp'&&shared?shared.hp:read(config,path),initial=raw==null?shown:raw*scale;
 const input=document.createElement('input');input.type='number';input.step='any';input.min=path.includes('attackBonuses')?'-100':'0';input.value=Number(initial.toFixed(6));input.dataset.unitField=path;input.setAttribute('aria-label',label);input.title=label==='COST'?'机体基础 COST（不含武器加价）':label+suffix;
 const meter=row.querySelector('em'),width=Number.parseFloat(meter?.style.width)||0,max=width>0?shown/(width/100):100;
 if(meter)meter.style.width=Math.max(0,Math.min(100,initial/Math.max(1,max)*100))+'%';
 input.oninput=()=>{if(!input.checkValidity()||!Number.isFinite(input.valueAsNumber))return;if(path.startsWith('mobility.')&&!config.mobility)config.mobility=structuredClone(unit.mobility||{worldScale:240});if(path==='attributes.shield.hp'&&shared)shared.hp=input.valueAsNumber;else write(config,path,input.valueAsNumber/scale);if(meter)meter.style.width=Math.max(0,Math.min(100,input.valueAsNumber/Math.max(1,max)*100))+'%';};
 if(path==='attributes.shield.hp'&&shared)input.title='共享盾牌 '+shared.name+'：修改影响所有使用单位';
 value.replaceChildren(input);value.classList.add('unit-inline-value');
 }
}
