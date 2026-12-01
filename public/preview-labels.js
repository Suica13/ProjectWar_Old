import {tagLabel} from './player-labels.js';
export function addPreviewLabels(host,u){
 const tags=document.createElement('div');tags.className='warehouse-tags';
 for(const t of (u.tags||[]).filter(t=>['EFSF','ZEON','PMC','OMNI','ZAFT','ORB'].includes(t)||/^(?:\d{4}T|CE_|UC_)/.test(t))){const tag=document.createElement('span');tag.textContent=/^(?:\d{4}T|CE_|UC_)/.test(t)?tagLabel(t):t;tag.translate=false;tag.title=tagLabel(t);tag.dataset.tag=t;tags.append(tag);}
 const terrains=document.createElement('div');terrains.className='warehouse-terrains';
 for(const [key,label] of [['ground','\u5730\u9762'],['space','\u5b87\u5b99']]){const tag=document.createElement('span');tag.textContent=label;tag.className=key;tag.classList.toggle('inactive',!((u.stats.adaptability?.[key]>=90||key==='ground'&&u.stats.adaptability?.air>=90)));terrains.append(tag);}
 host.append(tags,terrains);
}
