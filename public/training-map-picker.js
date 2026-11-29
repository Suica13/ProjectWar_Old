import {WATER_TEST_MAP,createWaterTerrain} from './water-map.js';
import {NEWCITY_MAP} from './newcity-map.js';
import {assetUrl} from './assets.js';
export function trainingMapPicker(host,defaultMap,onSelect,options={}){
 const dialog=document.createElement('dialog');dialog.id=options.id||'trainingMapPicker';dialog.innerHTML='<h2>\u9009\u62e9\u8bad\u7ec3\u573a\u5730\u56fe</h2><div class="training-map-options"></div><button class="cancel">\u53d6\u6d88</button>';
 if(options.title)dialog.querySelector('h2').textContent=options.title;
 const choices=[{map:defaultMap,name:'\u9ed8\u8ba4\u57ce\u5e02',image:null},{map:NEWCITY_MAP,name:NEWCITY_MAP.name,image:'maps/NEWCITY_01/preview.png'},...(!options.roomOnly?[{map:WATER_TEST_MAP,name:WATER_TEST_MAP.name,image:null}]:[])].filter(choice=>!options.roomOnly||choice.map.id===NEWCITY_MAP.id);
 for(const {map,name,image}of choices){const b=document.createElement('button');b.dataset.map=map.id;if(map.id==='WATER_TEST'){const preview=createWaterTerrain(map);preview.style.cssText='width:100%;height:auto;max-height:200px;object-fit:contain';b.append(preview);}if(image){const img=document.createElement('img');img.src=assetUrl(image);b.append(img);}const label=document.createElement('strong');label.textContent=name;b.append(label);b.onclick=async()=>{for(const button of dialog.querySelectorAll('button'))button.disabled=true;try{await onSelect(map);dialog.close();}catch(error){label.textContent=error.message;}finally{for(const button of dialog.querySelectorAll('button'))button.disabled=false;}};dialog.querySelector('.training-map-options').append(b);}
 dialog.querySelector('.cancel').onclick=()=>dialog.close();host.append(dialog);return dialog;
}
