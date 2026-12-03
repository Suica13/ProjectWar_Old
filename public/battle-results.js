import {teamFactionName} from './faction-rules.js';
export const resultsMarkup=`<section id="resultsOverlay" hidden><div class="results-heading"><small>BATTLE RESULT</small><h1></h1><div id="resultTeams"></div></div><div class="results-main"><div class="results-rankings">${[0,1].map(team=>`<section class="result-ranking" data-team="${team}"><h2></h2><div class="result-scroll" tabindex="0"><table><thead><tr><th>#</th><th>玩家</th><th>击杀</th><th>死亡</th><th>助攻</th><th>积分</th></tr></thead><tbody></tbody></table></div></section>`).join('')}</div><section class="results-chat"><h2>房间通讯</h2><div id="resultsChatLog" role="log"></div><form id="resultsChatForm"><input maxlength="180" aria-label="输入房间消息" placeholder="输入房间消息…"><button type="submit">发送</button></form></section></div><footer class="results-footer"><div class="results-reserved"></div><button id="returnLobby"><span>回到房间</span><small id="returnCountdown"></small></button></footer></section>`;
export const resultsStyle=`
#resultsOverlay{z-index:22;display:grid;grid-template-rows:auto minmax(0,1fr) 92px;gap:24px;overflow:hidden;padding:28px 34px;background:radial-gradient(ellipse at 50% 0,#20424d,#081820 65%);box-shadow:inset 0 0 80px #0006}
#resultsOverlay .results-heading{display:grid;grid-template-columns:minmax(0,1fr) 300px minmax(0,1fr);grid-template-rows:24px auto;column-gap:24px;align-items:center;position:relative;text-align:center;border-bottom:1px solid #487683;padding-bottom:24px}
#resultsOverlay .results-heading>small{grid-column:2;grid-row:1;color:#93b7c3;letter-spacing:7px;font-size:15px}
#resultsOverlay h1{grid-column:2;grid-row:2;font-size:64px;letter-spacing:16px;margin:8px 0 20px;color:#f5df9e;text-shadow:0 0 25px #dab65b55}
#resultsOverlay[data-result=loss] h1{color:#e9a3ac;text-shadow:0 0 25px #ba556355}
#resultTeams{display:contents}#resultTeams .result-team:first-child{grid-column:1;grid-row:2}#resultTeams .result-team:last-child{grid-column:3;grid-row:2}
#resultTeams .result-team{padding:16px 22px;font-size:25px;background:#0b1a23;border-color:#397c99}
#resultTeams .result-team:last-child{border-color:#9e5463}#resultTeams .result-team i{background:linear-gradient(90deg,#173a50,#287f9b);opacity:.75}#resultTeams .result-team:last-child i{background:linear-gradient(90deg,#462534,#a24b5d)}
.results-main{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,1fr);gap:24px;min-height:0;min-width:0}
.results-rankings{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:24px;min-height:0}
.result-ranking{display:flex;flex-direction:column;min-height:0;min-width:0;border:1px solid #367d96;background:#0b202bd9}
.result-ranking[data-team="1"]{border-color:#934e60;background:#261c26b0}
#resultsOverlay .result-ranking h2{flex:none;margin:0;padding:16px 20px;font-size:24px;letter-spacing:2px;background:linear-gradient(90deg,#24586b,transparent);border-bottom:1px solid #407487}
#resultsOverlay .result-ranking[data-team="1"] h2{background:linear-gradient(90deg,#633344,transparent);border-color:#824657}
.result-scroll{overflow:auto;min-height:0;flex:1;scrollbar-color:#577e8b #0a1821;scrollbar-width:thin;overscroll-behavior:contain}
#resultsOverlay .results-chat{display:flex;flex-direction:column;min-width:0;min-height:0;border:1px solid #367d96;background:#0b202bd9}
#resultsOverlay .results-chat h2{margin:0;padding:16px 20px;font-size:24px;border-bottom:1px solid #407487;background:linear-gradient(90deg,#24586b,transparent)}
#resultsChatLog{flex:1;min-height:0;overflow:auto;overflow-wrap:anywhere;padding:16px;font-size:20px;line-height:1.65;scrollbar-width:thin;scrollbar-color:#577e8b #0a1821}
#resultsChatLog>div{margin-bottom:12px}#resultsChatForm{display:flex;gap:10px;padding:12px;border-top:1px solid #35515e}#resultsChatForm input{flex:1;min-width:0;background:#071820;color:#e2f5ff;border:1px solid #527a88;padding:12px;font-size:18px}#resultsChatForm button{flex:none;background:#075f78;color:#e4fcff;border:1px solid #55c6d7;padding:10px 16px;font-size:19px}
#resultsOverlay table{width:100%;margin:0;border-collapse:separate;border-spacing:0;table-layout:fixed;font-size:20px;font-variant-numeric:tabular-nums}
#resultsOverlay th,#resultsOverlay td{padding:17px 7px;text-align:center;border-bottom:1px solid #57778744;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#resultsOverlay th{position:sticky;top:0;z-index:1;background:#142c38;color:#9fbfca;font-size:17px}
#resultsOverlay th:first-child{width:7%}#resultsOverlay th:nth-child(2){width:30%}#resultsOverlay td:nth-child(2),#resultsOverlay th:nth-child(2){text-align:left}
#resultsOverlay td:last-child{font-weight:bold;color:#f6dea0}#resultsOverlay tbody tr:nth-child(even){background:#ffffff04}
#resultsOverlay tr.result-self{background:#29606c88;box-shadow:inset 4px 0 #8effe3;color:#d6fff5}#resultsOverlay tr.result-self td:nth-child(2){font-weight:bold}
#resultsOverlay .results-footer{pointer-events:auto;position:static;display:flex;align-items:stretch;width:auto;gap:24px;border-top:1px solid #487683;padding:16px 0 0;min-width:0}
.results-reserved{flex:1;min-width:0;border:1px solid #35515e;background:#07151d66}
#returnLobby{flex:none;width:300px;display:flex;align-items:center;justify-content:center;gap:18px;border:1px solid #64d4e1;background:linear-gradient(120deg,#087a91,#164453);color:#e4fcff;font-size:25px;cursor:pointer}
#returnCountdown{margin:0;font-size:19px;color:#a8dce5}#returnLobby:disabled{cursor:default;opacity:.65}
`;
export function renderBattleResults(root,state,me,verdict,isHost){
 const match=state.match;
 root.querySelector('h1').textContent=verdict;
 root.dataset.result=match.gauge[0]===match.gauge[1]?'draw':match.gauge[me.team]>match.gauge[1-me.team]?'win':'loss';
 const key=JSON.stringify([match.gauge,match.maxGauge,match.factionRules,me.id,state.actors.map(a=>[a.id,a.team,a.name,a.kills,a.deaths,a.assists,a.score])]);
 if(root.resultsKey!==key){
  root.resultsKey=key;
  const teams=root.querySelector('#resultTeams');teams.replaceChildren();
  for(let team=0;team<2;team++){
   const label=`${team?'B':'A'} · ${match.factionRules?teamFactionName(match.factionRules,team):'TEAM '+(team?'B':'A')}`;
   const bar=document.createElement('div'),fill=document.createElement('i'),name=document.createElement('span'),value=document.createElement('b');
   bar.className='result-team';fill.style.width=`${Math.max(0,Math.min(100,match.gauge[team]/(match.maxGauge?.[team]??5000)*100))}%`;
   name.textContent=label;value.textContent=`${Math.round(match.gauge[team])} / ${Math.round(match.maxGauge?.[team]??5000)}`;bar.append(fill,name,value);teams.append(bar);
   const panel=root.querySelectorAll('.result-ranking')[team],body=panel.querySelector('tbody');panel.querySelector('h2').textContent=label;body.replaceChildren();
   const actors=state.actors.filter(a=>a.team===team).sort((a,b)=>(b.score||0)-(a.score||0)||(b.kills||0)-(a.kills||0)||String(a.id).localeCompare(String(b.id)));
   actors.forEach((a,index)=>{
    const row=document.createElement('tr');if(a.id===me.id){row.className='result-self';row.setAttribute('aria-current','true');}
    [index+1,a.name||a.id,a.kills||0,a.deaths||0,a.assists||0,Math.round(a.score||0)].forEach((value,i)=>{const td=document.createElement('td');td.textContent=value;if(i===1){td.translate=false;td.title=value;}row.append(td);});body.append(row);
   });
  }
 }
 if(!root.hidden&&!root.resultsLocated){
  const row=root.querySelector('.result-self');if(row){const scroller=row.closest('.result-scroll');const r=row.getBoundingClientRect(),s=scroller.getBoundingClientRect();scroller.scrollTop+=(r.top-s.top+r.height/2-s.height/2)/(s.height/scroller.clientHeight);}
  root.resultsLocated=true;
 }
 const source=document.getElementById('chatLog'),log=root.querySelector('#resultsChatLog');
 if(source&&log.chatKey!==source.textContent){const bottom=log.scrollHeight-log.scrollTop-log.clientHeight<40||log.chatKey==null;log.chatKey=source.textContent;log.replaceChildren(...[...source.children].map(c=>c.cloneNode(true)));if(bottom)log.scrollTop=log.scrollHeight;}
 const button=root.querySelector('#returnLobby');button.hidden=false;button.disabled=!isHost;button.title=isHost?'':'等待房主返回房间';
 root.querySelector('#returnCountdown').textContent=`${Math.max(0,Math.ceil(match.returnRemaining??30))} s`;
}
