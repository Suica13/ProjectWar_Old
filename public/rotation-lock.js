import {settings,saveSettings} from './settings.js';
export function installRotationLock(host){
 const row=document.createElement('label'),label=document.createElement('span'),toggle=document.createElement('input');
 label.textContent='\u9501\u5b9a\u6a2a\u5c4f';toggle.id='rotationLock';toggle.type='checkbox';toggle.checked=settings.rotationLock;row.append(label,toggle);host.append(row);
 const status=document.createElement('small');status.className='rotation-lock-status';host.append(status);
 async function apply(){
  status.textContent='';
  if(!settings.rotationLock){screen.orientation?.unlock?.();return;}
  try{
   if(!screen.orientation?.lock)throw new Error('unsupported');
   if(!document.fullscreenElement&&document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();
   await screen.orientation.lock('landscape');
  }catch{settings.rotationLock=false;toggle.checked=false;saveSettings();status.textContent='\u5f53\u524d\u6d4f\u89c8\u5668\u4e0d\u652f\u6301\u6216\u672a\u5141\u8bb8\u65cb\u8f6c\u9501\u5b9a';}
 }
 toggle.onchange=()=>{settings.rotationLock=toggle.checked;saveSettings();void apply();};
 if(settings.rotationLock)document.addEventListener('pointerdown',()=>void apply(),{once:true});
}
