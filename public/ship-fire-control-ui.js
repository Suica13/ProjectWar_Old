import {turretStatus} from './vehicle-controller.js';
let panel,lastTime=-Infinity,lastUnit,lastSlot;
export function updateShipPanel(model,a,time){
 panel??=Object.assign(document.createElement('section'),{className:'ship-fire-control'});
 if(!panel.isConnected)document.querySelector('.weapons').append(panel);
 const ship=model.unit.vehicleController?.type==='ship';panel.hidden=!ship;if(!ship)return;
 if(lastSlot===a.slot&&lastUnit===a.unitId&&time>=lastTime&&time-lastTime<.1)return;lastTime=time;lastUnit=a.unitId;lastSlot=a.slot;
 const fragment=document.createDocumentFragment(),title=document.createElement('strong');title.textContent='舰炮火控 · '+(a.shipAimMode==='direction'?'平行方向':'准星汇聚')+' [F 切换]';fragment.append(title);
 for(const[slot,w]of model.weapons.entries()){
  if(slot!==a.slot||w.disabled||!w.muzzle?.mounts?.length)continue;
  const group=document.createElement('div');group.className='ship-turret-group';const label=document.createElement('span');label.textContent=w.name;group.append(label);
  for(const[i,m]of w.muzzle.mounts.entries()){
   const chip=document.createElement('span');let status=turretStatus(model.unit,a,m.bone),text={ready:'可射击',turning:'转向中',outside:'射界外'}[status];
   if(status==='ready'&&(a.weaponReady?.[slot]||0)>time){status='cooldown';text='冷却 '+((a.weaponReady[slot]-time).toFixed(1))+'秒';}
   chip.className='ship-turret-state '+status;chip.textContent=(i+1)+' '+text;chip.title=m.bone;group.append(chip);
  }fragment.append(group);
 }
 panel.replaceChildren(fragment);
}
