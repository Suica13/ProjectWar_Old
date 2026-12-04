import {installFrameCapture} from './frame-capture.js';
import {settings,saveSettings} from './settings.js';
import {installLanguageSettings} from './i18n.js';
export function organizeSettings(host,captureContext,resizeWorld,updateRenderer,runScenario){
 const grid=document.createElement('div');grid.className='settings-grid';
 const group=(title,description)=>{const section=document.createElement('section');section.className='settings-section';const h=document.createElement('h3'),p=document.createElement('p');h.textContent=title;p.textContent=description;section.append(h,p);grid.append(section);return section;};
 const sound=group('声音','独立调整音乐与战斗音效'),visual=group('画面','画面表现与性能'),controls=group('操作与存档','移动设备、出击设置与存档'),debug=group('调试','查看战斗及编辑预览中的盾牌判定盒');
 const move=(id,target)=>{const n=document.getElementById(id);if(n)target.append(n.closest('label')||n);};
 sound.append(document.getElementById('audioSettings'));move('musicSelect',sound);
 const qualityRow=document.createElement('label'),quality=document.createElement('select');quality.id='graphicsQuality';qualityRow.append('画面等级',quality);for(const [value,label] of [['auto','自动'],['high','高画质'],['balanced','均衡'],['performance','性能优先']])quality.add(new Option(label,value));quality.value=settings.graphicsQuality;quality.onchange=()=>{settings.graphicsQuality=quality.value;saveSettings();};visual.append(qualityRow);
 const rendererInfo=document.createElement('p');rendererInfo.textContent='战场渲染器：WebGL / TWGL';visual.append(rendererInfo);
 const trimRow=document.createElement('label'),trim=document.createElement('input');
 trim.id='trimSprites';trim.type='checkbox';trim.checked=settings.trimSprites;
 trim.onchange=()=>{settings.trimSprites=trim.checked;saveSettings();updateRenderer();};
 trimRow.append(trim,'裁剪机体贴图透明边缘（WebGL，可能改变远景像素）');visual.append(trimRow);
 const pixelRow=document.createElement('label'),pixelLimit=document.createElement('input');
 pixelLimit.type='checkbox';pixelLimit.id='limitWorldPixels';pixelLimit.checked=settings.limitWorldPixels;
 pixelLimit.onchange=()=>{settings.limitWorldPixels=pixelLimit.checked;saveSettings();resizeWorld?.();};
 pixelRow.append(pixelLimit,'降低高分屏战场分辨率（保留界面清晰度）');visual.append(pixelRow);
 for(const id of ['dynamicShadows','particleEffects'])move(id,visual);
 for(const id of ['rotationLock','entryStyle'])move(id,controls);
 const status=host.querySelector('.rotation-lock-status');if(status)controls.append(status);
 const storage=document.createElement('div');storage.id='settingsStorage';controls.append(storage);const existing=document.getElementById('profileDirectory');if(existing)storage.append(existing);
 const statsLabel=document.createElement('label'),stats=document.createElement('input');stats.type='checkbox';stats.id='performanceStats';stats.checked=settings.performanceStats;stats.onchange=()=>{settings.performanceStats=stats.checked;saveSettings();};statsLabel.append(stats,'性能统计');debug.append(statsLabel);
 move('debugHitboxes',debug);debug.append(document.getElementById('inspect'));
 for(const input of sound.querySelectorAll('input[type=range]')){const output=document.createElement('output');const update=()=>output.textContent=Math.round(Number(input.value)*100)+'%';input.addEventListener('input',update);update();input.parentElement.append(output);}
 const footer=document.createElement('footer');footer.className='settings-actions';footer.append(document.getElementById('leaveBattle'));installLanguageSettings(grid);
 const tabs=document.createElement('nav');tabs.className='settings-tabs';tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','设置');
 const sections=[visual,sound,controls,grid.querySelector('.language-settings'),debug],buttons=[];
 const activate=index=>{sections.forEach((section,i)=>{section.hidden=i!==index;buttons[i].setAttribute('aria-selected',String(i===index));buttons[i].tabIndex=i===index?0:-1;});};
 for(const [index,section] of sections.entries()){
  const button=document.createElement('button');button.type='button';button.id='settingsTab'+index;button.setAttribute('role','tab');button.textContent=section.querySelector('h3').textContent;
  section.id='settingsPage'+index;section.setAttribute('role','tabpanel');section.setAttribute('aria-labelledby',button.id);button.setAttribute('aria-controls',section.id);
  button.onclick=()=>activate(index);button.onkeydown=e=>{let next;if(e.key==='ArrowRight')next=(index+1)%sections.length;else if(e.key==='ArrowLeft')next=(index+sections.length-1)%sections.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=sections.length-1;if(next!=null){e.preventDefault();activate(next);buttons[next].focus();}};
  buttons.push(button);tabs.append(button);grid.append(section);
 }
 activate(0);host.append(tabs,grid,footer);
 return installFrameCapture(debug,host,captureContext,runScenario);
}
