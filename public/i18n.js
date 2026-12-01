import {uiTerms} from './locale-ui.js';
import {equipmentTerms} from './locale-equipment.js';
export const LANGUAGE_KEY='projectwar.language';
export const LANGUAGES=['auto','zh-CN','en','ja'];
export function systemLanguage(languages=[]){for(const value of languages){const code=String(value).toLowerCase();if(code.startsWith('zh'))return 'zh-CN';if(code.startsWith('ja'))return 'ja';if(code.startsWith('en'))return 'en';}return 'en';}
let preference='auto';try{const saved=globalThis.localStorage?.getItem(LANGUAGE_KEY);if(LANGUAGES.includes(saved))preference=saved;}catch{}
export const languagePreference=()=>preference;
export const language=()=>preference==='auto'?systemLanguage(globalThis.navigator?.languages||[globalThis.navigator?.language]):preference;
const dictionary=new Map([...equipmentTerms,...uiTerms].map(([zh,en,ja])=>[zh,[en,ja]]));
const escape=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const pattern=new RegExp([...dictionary.keys()].sort((a,b)=>b.length-a.length).map(escape).join('|'),'g');
const cache=new Map();
export function translate(value,locale=language()){
 const text=String(value??'');if(locale==='zh-CN'||!/[\u3400-\u9fff]/.test(text)||locale==='ja'&&/[\u3040-\u30ff]/.test(text))return text;
 const key=locale+'|'+text;if(cache.has(key))return cache.get(key);
 const column=locale==='ja'?1:0,exact=dictionary.get(text.trim());
 let result;
 if(exact)result=text.replace(text.trim(),exact[column]);
 else if(/^(宇宙世纪|宇宙纪元) (\d+) · 第 (\d+) 阶段$/.test(text)){
  const [,era,year,phase]=text.match(/^(宇宙世纪|宇宙纪元) (\d+) · 第 (\d+) 阶段$/);result=locale==='ja'?`${era==='宇宙世纪'?'宇宙世紀':'コズミック・イラ'} ${year}・第${phase}段階`:`${era==='宇宙世纪'?'Universal Century':'Cosmic Era'} ${year} · Phase ${phase}`;
 }else{
  const prepared=text.replace(/第 (\d+) 阶段/g,(_,n)=>locale==='ja'?`第${n}段階`:`Phase ${n}`).replace(/(\d+)\s*级/g,(_,n)=>locale==='ja'?`Lv.${n}`:`Lv.${n}`);
  result=prepared.replace(pattern,key=>locale==='en'?' '+dictionary.get(key)[column]+' ':dictionary.get(key)[column]);
  if(locale==='en')result=result.replace(/\s+/g,' ').replace(/\s+([,.:;!?%）)\]])/g,'$1').replace(/([（(\[])\s+/g,'$1').trim();
 }
 if(cache.size>4096)cache.clear();cache.set(key,result);return result;
}
export function setLanguage(next){if(!LANGUAGES.includes(next))return false;preference=next;cache.clear();try{globalThis.localStorage?.setItem(LANGUAGE_KEY,next);}catch{}if(typeof window!=='undefined')window.dispatchEvent(new Event('projectwar-language-changed'));return true;}
export function matchesLocalized(query,...values){const q=String(query).trim().toLocaleLowerCase();return values.some(v=>String(v??'').toLocaleLowerCase().includes(q)||translate(v).toLocaleLowerCase().includes(q));}
// Incremental display adapter for the legacy DOM UI. No input values, data IDs,
// protocol fields or source objects are rewritten. Only changed subtrees are visited.
const originals=new WeakMap(),attrs=new WeakMap();
const excluded='script,style,[contenteditable="true"],[translate="no"],[data-i18n-skip="true"],#inspector,.editor-dialog';
function skipped(node){return !!(node.nodeType===1?node:node.parentElement)?.closest(excluded);}
function renderText(node){
 if(skipped(node)||node.parentElement?.closest('input,textarea'))return;
 const current=node.nodeValue,previous=originals.get(node);if(!previous&&!/[\u3400-\u9fff]/.test(current))return;if(previous?.rendered===current&&previous.locale===language())return;const source=previous&&current===previous.rendered?previous.source:current;
 const rendered=translate(source);originals.set(node,{source,rendered,locale:language()});
 const option=node.parentElement;if(option?.tagName==='OPTION'&&!option.hasAttribute('value'))option.setAttribute('value',source);
 if(current!==rendered)node.nodeValue=rendered;
}
function renderAttributes(node){if(skipped(node))return;let saved=attrs.get(node);if(!saved){saved=new Map();attrs.set(node,saved);}for(const attr of ['title','placeholder','aria-label','alt','data-mode']){if(!node.hasAttribute(attr))continue;const current=node.getAttribute(attr),previous=saved.get(attr),source=previous&&current===previous.rendered?previous.source:current,rendered=translate(source);saved.set(attr,{source,rendered});if(current!==rendered)node.setAttribute(attr,rendered);}}
export function localizeTree(root){
 if(skipped(root))return;
 if(root.nodeType===3){renderText(root);return;}if(root.nodeType!==1)return;
 renderAttributes(root);
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{acceptNode:n=>skipped(n)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
 for(let n=walker.nextNode();n;n=walker.nextNode())n.nodeType===3?renderText(n):renderAttributes(n);
}
let installed=false;
export function installLocalization(){if(installed)return;installed=true;
 const update=()=>{document.documentElement.lang=language();localizeTree(document.body);};update();
 const observer=new MutationObserver(records=>{const roots=new Set();for(const record of records){if(record.type==='childList')for(const node of record.addedNodes)roots.add(node);else roots.add(record.target);}for(const root of roots){if(!root.isConnected||skipped(root))continue;let parent=root.parentNode;while(parent&&!roots.has(parent))parent=parent.parentNode;if(!parent)localizeTree(root);}});
 observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['title','placeholder','aria-label','alt','data-mode']});
 window.addEventListener('projectwar-language-changed',update);
 window.addEventListener('languagechange',()=>{if(preference==='auto')update();});
}
export function installLanguageSettings(host){
 const section=document.createElement('section');section.className='settings-section language-settings';
 const heading=document.createElement('h3');heading.textContent='语言';
 const button=document.createElement('button');button.type='button';button.id='languageSettings';button.textContent='语言 / Language / 言語';button.translate=false;button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls','languageOptions');
 const options=document.createElement('div');options.id='languageOptions';options.hidden=true;
 const label=document.createElement('label');const name=document.createElement('span');name.textContent='语言';const select=document.createElement('select');select.id='languageSelect';select.setAttribute('aria-label','语言');
 for(const [value,title]of [['auto','跟随系统 / System default / システム設定'],['zh-CN','简体中文'],['en','English'],['ja','日本語']]){const option=new Option(title,value);option.translate=false;select.append(option);}
 select.value=preference;select.onchange=()=>setLanguage(select.value);label.append(name,select);
 const help=document.createElement('p');help.textContent='选择界面语言，首次启动跟随系统。';options.append(label,help);button.onclick=()=>{options.hidden=!options.hidden;button.setAttribute('aria-expanded',String(!options.hidden));if(!options.hidden)select.focus();};section.append(heading,button,options);host.prepend(section);
}
