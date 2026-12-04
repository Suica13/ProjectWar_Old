import {NATIVE_PVP_MAPS} from './native-pvp-maps.js';
import {JABURO_MAP} from './jaburo-map.js';
import {NEW_PVP_MAPS} from './pvp-maps.js';
import {loadBattleMap} from './battle-map.js';
import {SPACE_MAP} from './space-map.js';
import {WATER_TEST_MAP} from './water-map.js';
import {NEWCITY_MAP} from './newcity-map.js';
import {assetUrl} from './assets.js';
// Both pickers share small previews. The full combat map and its sprite images
// are collectible immediately after the thumbnail is copied.
const thumbnails = new WeakMap();
function thumbnail(map) {
 let promise = thumbnails.get(map);
 if (!promise) {
  promise = loadBattleMap(map).then(source => {
   const result = document.createElement('canvas');
   result.width = map.proceduralTheme ? 300 : 400;
   result.height = map.proceduralTheme ? 200 : Math.round(result.width * source.height / source.width);
   result.getContext('2d').drawImage(source, 0, 0, result.width, result.height);
   return result;
  }).catch(error => { thumbnails.delete(map); throw error; });
  thumbnails.set(map, promise);
 }
 return promise;
}
export function trainingMapPicker(host,defaultMap,onSelect,options={}){
 const dialog=document.createElement('dialog');dialog.id=options.id||'trainingMapPicker';dialog.innerHTML='<h2>\u9009\u62e9\u8bad\u7ec3\u573a\u5730\u56fe</h2><div class="training-map-options"></div><button class="cancel">\u53d6\u6d88</button>';
 if(options.title)dialog.querySelector('h2').textContent=options.title;
 const choices=[{map:defaultMap,name:'\u9ed8\u8ba4\u57ce\u5e02',image:null},{map:NEWCITY_MAP,name:NEWCITY_MAP.name,image:'maps/NEWCITY_01/preview.png'},...NATIVE_PVP_MAPS.map(map=>({map,name:map.name,image:map.preview})),...NEW_PVP_MAPS.map(map=>({map,name:map.name,image:null})),...(!options.roomOnly?[{map:JABURO_MAP,name:JABURO_MAP.name,image:'maps/JABURO/preview.png'},{map:WATER_TEST_MAP,name:WATER_TEST_MAP.name,image:null},{map:SPACE_MAP,name:SPACE_MAP.name,image:null}]:[])].filter(choice=>!options.roomOnly||choice.map.id===NEWCITY_MAP.id||NATIVE_PVP_MAPS.includes(choice.map)||!!choice.map.proceduralTheme);
 const pending = new Map();
 const observer = new IntersectionObserver(entries => {
  for (const entry of entries) {
   if (!entry.isIntersecting || !dialog.open) continue;
   const button = entry.target, map = pending.get(button);
   if (!map) continue;
   observer.unobserve(button);
   pending.delete(button);
   thumbnail(map).then(source => {
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    canvas.style.cssText = map.proceduralTheme ? 'width:100%;height:auto' : 'width:100%;height:auto;max-height:200px;object-fit:contain';
    canvas.getContext('2d').drawImage(source, 0, 0);
    button.prepend(canvas);
   }).catch(() => { pending.set(button,map); });
  }
 }, {root: dialog});
 new MutationObserver(() => {
  if (dialog.open) for (const button of pending.keys()) observer.observe(button);
  else observer.disconnect();
 }).observe(dialog, {attributes:true,attributeFilter:['open']});
 for (const {map,name,image} of choices) {
  const button=document.createElement('button');
  button.dataset.map=map.id;
  if (image) {
   const img=document.createElement('img');
   img.loading='lazy';
   img.src=assetUrl(image);
   button.append(img);
  } else if (map.proceduralTheme || map.id==='WATER_TEST' || map.environment==='space') {
   pending.set(button,map);
  }
  const label=document.createElement('strong');
  label.textContent=name;
  button.append(label);
  button.onclick=async()=>{
   for(const control of dialog.querySelectorAll('button'))control.disabled=true;
   try{await onSelect(map);dialog.close();}
   catch(error){label.textContent=error.message;}
   finally{for(const control of dialog.querySelectorAll('button'))control.disabled=false;}
  };
  dialog.querySelector('.training-map-options').append(button);
 }
 dialog.querySelectorAll('button'))button.disabled=true;try{await onSelect(map);dialog.close();}catch(error){label.textContent=error.message;}finally{for(const button of dialog.querySelectorAll('button'))button.disabled=false;}};dialog.querySelector('.training-map-options').append(b);}
 dialog.querySelector('.cancel').onclick=()=>dialog.close();host.append(dialog);return dialog;
}
