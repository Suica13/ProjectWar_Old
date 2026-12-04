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
// Compact presentation is limited to cards, badges and filters; detail text stays full.
export function translateCompact(value,locale=language()){
 const full=translate(value,locale);if(locale==='zh-CN')return full;
 const labels={
  '地球联邦军':['EFSF','連邦'],'地球联邦':['EFSF','連邦'],
  '地球联合军':['OMNI','連合'],'吉翁公国军':['ZEON','ジオン'],
  '民间军事公司':['PMC','PMC'],'扎夫特':['ZAFT','ZAFT'],'奥布':['ORB','オーブ'],
  '机动战士':['MS','MS'],'机动装甲':['MA','MA'],
  '地面':['Gnd','地'],'宇宙':['Spc','宇'],
  '泛用':['Gen.','汎用'],'突击':['Raid','強襲'],'支援':['Supp.','支援'],
  '一般':['Std.','一般'],'未配属':['Empty','未配属'],
  '全部阵营':['Factions','全勢力'],'全部年代':['Eras','全年代'],
  '全部属性':['Roles','全属性'],'库存顺序':['Stock order','所持順'],
 };
 const entry=labels[String(value).trim()];if(entry)return entry[locale==='ja'?1:0];
 const era=String(value).match(/^(宇宙世纪|宇宙纪元) (\d+) · 第 (\d+) 阶段$/);
 if(era)return `${era[1]==='宇宙世纪'?'U.C.':'C.E.'}${era[2]} · T${era[3]}`;
 if(locale==='en')return full.replace(/Universal Century\s*/g,'U.C.').replace(/Cosmic Era\s*/g,'C.E.').replace(/Phase (\d+)/g,'T$1')
  .replace(/High Mobility Ground Type/g,'HM Ground').replace(/High Mobility/g,'HM').replace(/Ground Type/g,'Ground').replace(/Commander Type/g,'Cmdr.').replace(/Mass Production Type/g,'MP').replace(/Early type/gi,'Early').replace(/Late type/gi,'Late')
  .replace(/Machine gun/gi,'MG').replace(/Beam rifle/gi,'BR').replace(/Beam saber/gi,'B. saber').replace(/Missile Container/gi,'Missile pod').replace(/Mobile suit/gi,'MS').replace(/Mobile armor/gi,'MA');
 return full.replace(/モビルスーツ/g,'MS').replace(/モビルアーマー/g,'MA').replace(/マシンガン/g,'MG').replace(/ビームライフル/g,'BR').replace(/陸戦高機動型/g,'陸戦高機動').replace(/先行量産型/g,'先行量産');
}
const compactSelector='.warehouse-tags,.warehouse-terrains,.custom-card-identity,.custom-card-tags,.custom-card-terrain,.custom-card-name-text,.custom-card-kit,.formation-kit-name,.warehouse-name,.formation-pilot-name,.warehouse-tools,.custom-unit-filters,[data-i18n-compact]';
export function setLanguage(next){if(!LANGUAGES.includes(next))return false;preference=next;cache.clear();try{globalThis.localStorage?.setItem(LANGUAGE_KEY,next);}catch{}if(typeof window!=='undefined')window.dispatchEvent(new Event('projectwar-language-changed'));return true;}
export function matchesLocalized(query,...values){const q=String(query).trim().toLocaleLowerCase();return values.some(v=>String(v??'').toLocaleLowerCase().includes(q)||translate(v).toLocaleLowerCase().includes(q)||translateCompact(v).toLocaleLowerCase().includes(q));}
// Incremental display adapter for the legacy DOM UI. No input values, data IDs,
// protocol fields or source objects are rewritten. Only changed subtrees are visited.
const originals=new WeakMap(),attrs=new WeakMap();
const excluded='script,style,[contenteditable="true"],[translate="no"],[data-i18n-skip="true"],#inspector,.editor-dialog';
function skipped(node){return !!(node.nodeType===1?node:node.parentElement)?.closest(excluded);}
function renderText(node){
 if(node.parentElement?.closest('input,textarea'))return;
 const current=node.nodeValue,previous=originals.get(node);if(!previous&&!/[\u3400-\u9fff]/.test(current))return;if(previous?.rendered===current&&previous.locale===language())return;const source=previous&&current===previous.rendered?previous.source:current;
 const compact=!!node.parentElement?.closest(compactSelector);const rendered=compact?translateCompact(source):translate(source);
 if(compact&&rendered!==translate(source)&&node.parentElement.childElementCount===0&&!node.parentElement.hasAttribute('title')){node.parentElement.setAttribute('title',source);renderAttributes(node.parentElement);}
 originals.set(node,{source,rendered,locale:language()});
 const option=node.parentElement;if(option?.tagName==='OPTION'&&!option.hasAttribute('value'))option.setAttribute('value',source);
 if(current!==rendered)node.nodeValue=rendered;
}
const translatedAttributes=['title','placeholder','aria-label','alt','data-mode'];
function renderAttributes(node, keys=translatedAttributes){
 let saved=attrs.get(node);
 for(const attr of keys){
  if(!node.hasAttribute(attr))continue;
  const current=node.getAttribute(attr),previous=saved?.get(attr);
  if(!previous&&!/[\u3400-\u9fff]/.test(current))continue;
  const source=previous&&current===previous.rendered?previous.source:current;
  const rendered=translate(source);
  if(!saved){saved=new Map();attrs.set(node,saved);}
  saved.set(attr,{source,rendered});
  if(current!==rendered)node.setAttribute(attr,rendered);
 }
}
export function localizeTree(root){
 if(skipped(root))return;
 if(root.nodeType===3){renderText(root);return;}if(root.nodeType!==1)return;
 renderAttributes(root);
 const walker=document.createTreeWalker(root,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
  acceptNode:n=>n.nodeType===1&&n.matches(excluded)?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT
 });
 for(let n=walker.nextNode();n;n=walker.nextNode())n.nodeType===3?renderText(n):renderAttributes(n);
}
let installed=false;
export function installLocalization(){
 if(installed)return;
 installed=true;
 const observer=new MutationObserver(records=>{
  const roots=new Set();
  for(const record of records){
   if(record.type==='attributes'){
    if(record.target.isConnected&&!skipped(record.target))renderAttributes(record.target,[record.attributeName]);
   }else if(record.type==='childList'){
    for(const node of record.addedNodes)roots.add(node);
   }else roots.add(record.target);
  }
  for(const root of roots){
   if(!root.isConnected)continue;
   let parent=root.parentNode;
   while(parent&&!roots.has(parent))parent=parent.parentNode;
   if(!parent)localizeTree(root);
  }
 });
 let previous=null;
 const update=()=>{
  const locale=language();
  if(previous===locale)return;
  observer.disconnect();
  document.documentElement.lang=locale;
  // The authored UI is Chinese. A return from another language restores it once.
  if(previous!==null||locale!=='zh-CN')localizeTree(document.body);
  if(locale!=='zh-CN')observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:translatedAttributes});
  previous=locale;
 };
 update();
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
