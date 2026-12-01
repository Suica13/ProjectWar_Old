import {installLanguageSettings} from './i18n.js';
export function organizeSettings(host){
 const grid=document.createElement('div');grid.className='settings-grid';
 const group=(title,description)=>{const section=document.createElement('section');section.className='settings-section';const h=document.createElement('h3'),p=document.createElement('p');h.textContent=title;p.textContent=description;section.append(h,p);grid.append(section);return section;};
 const sound=group('声音','独立调整音乐与战斗音效'),visual=group('画面','画面表现与性能'),controls=group('操作与存档','移动设备、出击设置与存档'),debug=group('调试','查看战斗及编辑预览中的盾牌判定盒');
 const move=(id,target)=>{const n=document.getElementById(id);if(n)target.append(n.closest('label')||n);};
 sound.append(document.getElementById('audioSettings'));move('musicSelect',sound);
 for(const id of ['dynamicShadows','particleEffects'])move(id,visual);
 for(const id of ['rotationLock','entryStyle'])move(id,controls);
 const status=host.querySelector('.rotation-lock-status');if(status)controls.append(status);
 const storage=document.createElement('div');storage.id='settingsStorage';controls.append(storage);const existing=document.getElementById('profileDirectory');if(existing)storage.append(existing);
 move('debugHitboxes',debug);debug.append(document.getElementById('inspect'));
 for(const input of sound.querySelectorAll('input[type=range]')){const output=document.createElement('output');const update=()=>output.textContent=Math.round(Number(input.value)*100)+'%';input.addEventListener('input',update);update();input.parentElement.append(output);}
 const footer=document.createElement('footer');footer.className='settings-actions';footer.append(document.getElementById('leaveBattle'));host.append(grid,footer);installLanguageSettings(grid);
}
