import {allowedInFactionBattle} from './faction-rules.js';
import {installMapRadar,refreshMapRadar,DeploymentMapZoom} from './map-radar.js';
import {equipmentName} from './weapon-loadout.js';
import {mapBases,resolveDeployment} from './deployment-points.js';
import {drawMapMarker,drawBaseZone,baseZoneRadius} from "./map-markers.js";
import { loadoutCost, respawnSeconds, unitData, formationLoadouts } from "./catalog.js";
import { assetUrl } from "./assets.js";

export class SortieUI {
  constructor(data, base, mapCanvas, deploy, reset, actions = {}) {
    Object.assign(this, {
      data,
      actions,
      base,
      mapCanvas,
      deploy,
      reset,
      selected: base.profile.unit,
      spawnId: "base",
    });
    this.killSeen = new Set();
    const style = document.createElement("style");
    style.textContent = `
      #sortieOverlay,#resultsOverlay{position:absolute;inset:30px;z-index:18;background:#071820f5;border:1px solid #59929e;padding:28px;color:#dbf4fa}
      #sortieOverlay[hidden],#resultsOverlay[hidden],#redeploy[hidden]{display:none}
      .sortie-layout{display:grid;grid-template-columns:1fr 500px;gap:30px;height:850px}
      #deploymentMap{height:820px;width:1100px;max-width:100%;display:block;margin:auto;cursor:pointer}
      #sortieCards{overflow:auto;display:flex;flex-direction:column;gap:12px}
      #sortieCards button{min-height:120px;text-align:left;display:flex;align-items:center;gap:18px;background:#18303d;border:2px solid #416571;color:#e2f5ff;padding:8px;font-size:22px}
      #sortieCards button.selected{border-color:#6cf4e7;background:#21535c}
      #sortieCards img{width:100px;height:100px;object-fit:contain} #sortieCards small{display:block;font-size:18px;margin-top:8px}
      #confirmDeployment{display:block;margin:12px auto;width:320px;height:56px;font-size:25px}
      #redeploy{position:absolute;bottom:150px;left:760px;width:400px;height:60px;z-index:16;font-size:24px}
      #killFeed{position:absolute;left:44px;top:320px;pointer-events:none;font-size:21px;z-index:6;text-shadow:0 2px 4px #000}
      #killFeed div{display:flex;align-items:center;gap:12px;margin-bottom:10px} #killFeed img{width:40px;height:28px;object-fit:contain}
      #resultsOverlay h1{text-align:center;font-size:38px;margin:50px} #resultsOverlay table{width:90%;margin:40px auto;border-collapse:collapse;font-size:26px} #resultsOverlay td,#resultsOverlay th{padding:22px;text-align:left;border-bottom:1px solid #5a7786} #returnCountdown{text-align:center;font-size:26px}
      #sortieOverlay{inset:28px;background:linear-gradient(115deg,#071923fa,#102c37f5);border:1px solid #547e89;box-shadow:inset 0 0 90px #0008,0 12px 70px #000a;padding:24px 32px}
      #sortieOverlay h2{margin:0 0 18px;padding:14px 20px;border-left:5px solid #70e1e4;border-bottom:1px solid #578793;background:linear-gradient(90deg,#285467aa,transparent);font-size:28px;letter-spacing:4px}
      .sortie-layout{height:820px;grid-template-columns:minmax(0,1fr) 510px;gap:24px}
      #deploymentMap{height:820px;background:radial-gradient(ellipse,#203d49,#081820);border:1px solid #3c6270;box-shadow:inset 0 0 45px #0008}
      #sortieCards{padding:4px 10px 4px 0;scrollbar-color:#527e88 #10232e}
      #sortieCards button{min-height:122px;flex-shrink:0;border:1px solid #436170;border-left:4px solid #436170;background:linear-gradient(100deg,#233f4c,#102431);transition:background .15s,border-color .15s;box-shadow:0 3px 9px #0004}
      #sortieCards button:disabled{opacity:.4;cursor:not-allowed}
      #sortieCards button:not(:disabled):hover{background:#294b59;border-color:#92cbd4}
      #sortieCards button.selected{border-color:#7de9df;background:linear-gradient(100deg,#286575,#173944);box-shadow:inset 0 0 20px #63d6d512,0 0 12px #55cfc522}
      #sortieCards img{background:radial-gradient(ellipse,#4f788977,#10202a88);border:1px solid #617f8c66}
      #sortieCards small{color:#adcbd6;font-size:16px;line-height:1.6}
      #confirmDeployment{margin:18px 0 0 auto;width:510px;background:linear-gradient(110deg,#26798a,#194754);border:1px solid #80dcdf;letter-spacing:6px;box-shadow:0 4px 16px #0008;color:#edffff}
      #confirmDeployment:not(:disabled):hover{background:#328b9a}
      #confirmDeployment:disabled{opacity:.4;cursor:default}
      #confirmDeployment.opening:disabled{opacity:1}
      #battleFade{position:absolute;inset:0;background:#000;z-index:19;pointer-events:none}
      #battleStartCutin{will-change:opacity;position:absolute;inset:40% 0 auto;z-index:21;text-align:center;font-size:78px;letter-spacing:16px;padding:30px;color:#e1faff;border-block:2px solid #7bddef;background:linear-gradient(90deg,transparent,#154563dd,transparent);pointer-events:none}
      #selectionCountdown{position:absolute;top:26px;left:50%;transform:translateX(-50%);z-index:26;font-size:26px;color:#fff;pointer-events:none}
      #battleFade[hidden],#battleStartCutin[hidden],#selectionCountdown[hidden]{display:none}
      #resultCutin{position:absolute;inset:0;z-index:20;display:flex;align-items:center;justify-content:center;pointer-events:none;background:#020a1255}
      #resultCutin[hidden],#killToast[hidden],#returnLobby[hidden]{display:none}
      #resultCutin strong{width:100%;padding:36px;text-align:center;font-size:90px;letter-spacing:24px;color:#d6faff;border-block:2px solid #79d7ee;background:linear-gradient(90deg,transparent,#173d58ee 25%,#173d58ee 75%,transparent);text-shadow:0 0 28px #66dfff;animation:resultReveal .65s ease-out both}
      #resultCutin[data-result="loss"] strong{color:#ffc7cd;border-color:#de7584;text-shadow:0 0 28px #ed5c76;background:linear-gradient(90deg,transparent,#542333ee 25%,#542333ee 75%,transparent)}
      @keyframes resultReveal{from{opacity:0;transform:scaleX(1.12)}to{opacity:1;transform:scaleX(1)}}
      #resultsOverlay{z-index:22;overflow:auto}
      #resultsOverlay h1{margin:18px;font-size:38px} #resultsOverlay table{margin:20px auto;font-size:20px} #resultsOverlay td,#resultsOverlay th{padding:12px 16px}
      #resultTeams{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin:20px 5%}
      .result-team{position:relative;isolation:isolate;padding:18px 20px;border:1px solid #587b8d;background:#102330;overflow:hidden;display:flex;justify-content:space-between;font-size:24px;color:white}
      .result-team i{position:absolute;inset:0 auto 0 0;z-index:-1;background:#286b9b}.result-team:last-child i{background:#964857}
      #returnLobby{display:block;margin:16px auto;padding:14px 44px;background:#22556a;border:1px solid #89d8df;color:white;font-size:23px}
      #returnCountdown{margin:12px;font-size:20px}
      #killToast{position:absolute;bottom:200px;left:50%;transform:translateX(-50%);z-index:15;pointer-events:none;padding:16px 60px;border-block:1px solid #ffe2a0;background:linear-gradient(90deg,transparent,#1c334ddd,transparent);color:#ffe8ac;font-size:32px;letter-spacing:5px;text-shadow:0 0 16px #ffbd61}
      @keyframes killReveal{0%{opacity:0;translate:0 18px}12%,75%{opacity:1;translate:0 0}100%{opacity:0;translate:0 -10px}}
      #death{top:auto;bottom:160px;left:0;width:100%;text-align:center;transform:none}
    `;
    style.textContent += `
      #sortieOverlay{display:flex;flex-direction:column;min-height:0;overflow:hidden}
      #sortieOverlay h2{flex:none}.sortie-layout{flex:1;min-height:0;height:auto;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:22px}
      .sortie-map-panel,.sortie-units,.sortie-chat{border:1px solid #377783;background:#08212cbb;min-height:0;min-width:0;padding:12px;display:flex;flex-direction:column}
      #sortieOverlay h3{margin:0 0 12px;padding:8px 12px;border-bottom:1px solid #4d9ca8;background:linear-gradient(90deg,#245567,transparent);font-size:23px}
      .deployment-map-shell{position:relative;display:flex;flex:1;min-height:0;min-width:0;background:#081820}.deployment-map-scroll{flex:1;min-height:0;min-width:0;overflow:auto;scrollbar-gutter:stable;contain:size;touch-action:none;border:1px solid #3c6270;cursor:grab;scrollbar-color:#527e88 #10232e}.deployment-map-scroll.dragging{cursor:grabbing}.sortie-map-panel #deploymentMap{max-width:none;flex:none;display:block;margin:auto;border:0;box-shadow:none;cursor:inherit}
      .sortie-map-panel footer{display:block;position:static;width:auto;flex:none;padding:12px 0;font-size:17px;color:#b8d5df}
      .sortie-left,.sortie-right{display:grid;grid-template-rows:minmax(0,1fr) minmax(0,.8fr);gap:22px;min-width:0;min-height:0}
      .sortie-wip{display:flex;align-items:center;justify-content:center;min-width:0;min-height:0;border:1px solid #294650;background:#071820;color:#6d8993;letter-spacing:6px;font-size:24px}
      #sortieCards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-content:start;gap:12px;min-height:0;padding:2px;overflow:auto}
      #sortieCards button{width:100%;min-width:0;min-height:145px;height:auto;gap:12px;font-size:21px;padding:12px}
      #sortieCards img{width:88px;height:88px;flex:none}#sortieCards button>span{min-width:0;flex:1}
      .sortie-name{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.sortie-tags{display:flex;gap:8px;margin:8px 0;flex-wrap:wrap}
      .sortie-tags b{border:1px solid #6e9ead;border-radius:3px;padding:3px 7px;font-size:18px;color:#f8dc9d}.sortie-tags b+ b{color:#a5e8f5}
      #sortieCards .sortie-equipment{white-space:nowrap;overflow-x:auto;display:block;max-width:100%;font-size:16px;cursor:help;scrollbar-width:thin}
      #sortieChatLog{flex:1;min-height:0;overflow:auto;padding:10px;font-size:19px;line-height:1.7;background:#051721;border:1px solid #325565}
      #sortieChatForm{display:flex;gap:12px;margin-top:12px}#sortieChatForm input{min-width:0;flex:1;padding:12px;background:#0b2431;color:white;border:1px solid #527a88;font-size:19px}#sortieChatForm button{width:100px;background:#075f78;color:white;border:1px solid #55c6d7;font-size:21px}
      #confirmDeployment{flex:none;width:49%;min-height:64px;margin-top:18px;font-weight:bold}
      #sortieUnitInfo{position:absolute;z-index:35;inset:18% 25%;background:#092630;border:2px solid #5ed8df;padding:25px;color:#e2f8ff;overflow:auto;font-size:22px}#sortieUnitInfo[hidden]{display:none}#sortieUnitInfo button{float:right;padding:10px 24px;background:#185769;color:white;border:1px solid #71c8d4}
      @media(max-width:850px){#sortieOverlay{inset:8px;padding:12px}.sortie-layout{gap:10px}#sortieCards{grid-template-columns:1fr}#sortieCards button{min-height:100px;font-size:16px}#sortieCards img{width:60px;height:60px}.sortie-tags b{font-size:14px}#sortieOverlay h3{font-size:18px;padding:5px}.sortie-map-panel footer{font-size:12px}#sortieUnitInfo{inset:12% 8%}}
`;
    document.head.append(style);
    document.getElementById("viewport").insertAdjacentHTML(
      "beforeend",
      `
      <section id="sortieOverlay" hidden><h2>选择出击地点</h2><div class="sortie-layout"><div class="sortie-left"><section class="sortie-map-panel"><h3>战场地图</h3><div class="deployment-map-shell"><div class="deployment-map-scroll"><canvas id="deploymentMap" width="1100" height="820"></canvas></div></div><footer>⌖ 绿色准星：当前出击位置　 ▣ 主基地　 ○ 据点</footer></section><section class="sortie-wip" aria-label="待开发区域">开发中</section></div><div class="sortie-right"><section class="sortie-units"><h3>可选单位（4）</h3><div id="sortieCards"></div></section><section class="sortie-chat"><h3>房间通讯</h3><div id="sortieChatLog"></div><form id="sortieChatForm"><input maxlength="180" placeholder="输入房间消息…"><button>发送</button></form></section></div></div><button id="confirmDeployment">确认出击</button></section>
      <button id="redeploy" hidden>打开重新出击面板</button><div id="killFeed"></div>
      <div id="battleFade" hidden></div><div id="battleStartCutin" hidden>开始作战</div><div id="selectionCountdown" hidden></div><div id="resultCutin" hidden><strong></strong></div><div id="killToast" hidden></div>
      <section id="resultsOverlay" hidden><h1>战斗结束</h1><div id="resultTeams"></div><table><thead><tr><th>队伍</th><th>玩家</th><th>击杀</th><th>死亡</th><th>助攻</th><th>积分</th></tr></thead><tbody></tbody></table><p id="returnCountdown"></p><button id="returnLobby" hidden>返回房间</button></section>`,
    );
    this.panelInfo=document.createElement('section');this.panelInfo.id='sortieUnitInfo';this.panelInfo.hidden=true;document.getElementById('viewport').append(this.panelInfo);
    document.getElementById('sortieChatForm').onsubmit=e=>{e.preventDefault();const input=e.currentTarget.querySelector('input'),text=input.value.trim();if(text)this.actions.sendChat?.(text);input.value='';};
    this.cutin = document.getElementById("resultCutin");
    document.getElementById("returnLobby").onclick = () =>
      this.actions.returnLobby?.();
    this.panel = document.getElementById("sortieOverlay");
    this.results = document.getElementById("resultsOverlay");
    this.button = document.getElementById("redeploy");
    this.button.onclick = () => this.open();
    document.getElementById("confirmDeployment").onclick = () => {
      if (!this.me || this.me.dead > 0 || this.phase === "selection" || !this.available().length) return;
      deploy(
        { unit: this.selected, kit: this.kit(this.selected),formationSlot:this.selectedIndex },
        this.spawnId,
      );
    };
    const scroll=this.panel.querySelector('.deployment-map-scroll');
    this.mapZoom=new DeploymentMapZoom(scroll,document.getElementById('deploymentMap'),()=>{this.mapPaintKey=null;if(this.lastState&&this.me)this.update(this.lastState,this.me);});
    installMapRadar(scroll.parentElement);
    this.mapResizeObserver=new ResizeObserver(()=>{if(this.lastState&&this.me&&!this.panel.hidden)this.update(this.lastState,this.me);});this.mapResizeObserver.observe(scroll);
    scroll.onclick = (e) => {
      if(this.mapZoom.dragged){this.mapZoom.dragged=false;return;}
      const canvas=document.getElementById("deploymentMap"),rect = canvas.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * canvas.width,
        y = ((e.clientY - rect.top) / rect.height) * canvas.height;
      const marker = this.markers?.find(
        (p) => Math.hypot(p.px - x, p.py - y) < 30 && p.owner === this.me.team,
      );
      if (marker) {
        this.spawnId = marker.id;this.syncChoice();
        if(this.phase==="selection")this.deploy({unit:this.selected,kit:this.kit(this.selected),formationSlot:this.selectedIndex},this.spawnId);
      }
    };
  }
  available(){return (this.me?.deploymentRoster??formationLoadouts(this.data,this.base.profile)).map((c,formationSlot)=>({...c,formationSlot})).filter(c=>c.unit&&allowedInFactionBattle(unitData(this.data,c.unit).unit,this.lastState?.match.factionRules,this.me?.team)&&(this.me?.unitReadyAt?.[c.formationSlot]||0)<=(this.time||0));}
  syncChoice(){if(this.phase!=="selection")this.actions.selectDeployment?.({unit:this.selected,kit:this.kit(this.selected),formationSlot:this.selectedIndex},this.spawnId);}
  kit(id, index = this.selectedIndex) {
    const roster = this.me?.deploymentRoster || formationLoadouts(this.data,this.base.profile);
    const locked = roster[index]?.unit === id ? roster[index] : roster.find(c => c.unit === id);
    if (locked) return locked.kit;
    return id === this.base.profile.unit
      ? this.base.profile.kit
      : this.base.profile.loadouts?.[id] ||
          unitData(this.data, id).unit.weaponKits[0].id;
  }
  resume(state, actor) {
    this.close();
    if (!actor) return;
    this.me = actor;
    this.phase = state.match.phase;
    this.time = state.time;
    const choice = actor.deploymentChoice;
    this.selectedIndex = choice?.formationSlot ?? actor.deploymentSlot;
    this.selected = actor.deploymentRoster?.[this.selectedIndex]?.unit ?? actor.unitId;
    if (actor.awaitingSortie || this.phase === "selection") this.open(true);
  }
  open(restoring = false) {
    this.reset();
    this.mapZoom.zoom=1;this.mapZoom.scroll.scrollLeft=0;this.mapZoom.scroll.scrollTop=0;this.mapSnapshotAt=-Infinity;this.mapPaintKey=null;this.centerDeploymentMap=true;
    this.spawnId = restoring ? this.me?.deploymentChoice?.spawnId || "base" : "base";
    this.panel.hidden = false;
    const cards = document.getElementById("sortieCards");
    cards.replaceChildren();
    const roster = this.me?.deploymentRoster ?? formationLoadouts(this.data,this.base.profile);
    this.rosterKey = JSON.stringify(roster.map(c => [c.unit,c.kit]));
    const units = roster.map(c => c.unit);
    const ready=this.available();
    if(!ready.some(c=>c.formationSlot===this.selectedIndex)&&ready.length){this.selectedIndex=ready[0].formationSlot;this.selected=ready[0].unit;}
    if (!units.includes(this.selected)) this.selected = units[0];
    if (units[this.selectedIndex] !== this.selected) this.selectedIndex = units.indexOf(this.selected);
    if (!restoring && ready.length) {
      if(this.phase==="selection")this.deploy({unit:this.selected,kit:this.kit(this.selected),formationSlot:this.selectedIndex},this.spawnId);
      this.syncChoice();
    }
    for (const [index,id] of units.entries()) {
      if(!id)continue;
      const model = unitData(this.data, id),
        u = model.unit,
        card = document.createElement("button");
      card.dataset.unit = id;
      card.dataset.formationSlot = index;
      card.classList.toggle("selected", index === this.selectedIndex);
      const icon = document.createElement("img");
      icon.src = assetUrl(
        `units/${id}/${u.materials.textures[u.materials.icon]}`,
      );
      const text = document.createElement("span");
      const title=document.createElement('strong');title.className='sortie-name';title.textContent=u.name;
      const tags=document.createElement('span');tags.className='sortie-tags';tags.innerHTML=`<b title="单位费用">⬡ ${loadoutCost(this.data,id,this.kit(id,index))}</b><b title="重新部署冷却">◷ ${respawnSeconds(this.data,id,this.kit(id,index))}秒</b>`;
      text.append(title,tags);
      const detail = document.createElement("small");
      detail.textContent = `${{ raid: "突击", general: "泛用", support: "支援", normal: "一般" }[u.combatRole]} · ${equipmentName(unitData(this.data,id),this.kit(id,index))}`;
      detail.className='sortie-equipment';detail.title='点击查看单位信息；横向滚动查看完整武装';
      detail.onclick=e=>{e.stopPropagation();this.showUnitInfo(model,this.kit(id,index));};
      const cooldown=document.createElement("small");cooldown.className="unit-ready-countdown";
      text.append(detail,cooldown);
      card.append(icon, text);
      cards.append(card);
      card.onclick = () => {
        this.selected = id;
        this.selectedIndex = index;this.syncChoice();
        if(this.phase==="selection")this.deploy({unit:id,kit:this.kit(id,index),formationSlot:index},this.spawnId);
        for (const c of cards.children)
          c.classList.toggle("selected", c === card);
      };
    }
  }
  showUnitInfo(model,kit){
    const box=this.panelInfo;box.replaceChildren();const close=document.createElement('button');close.textContent='关闭';close.onclick=()=>box.hidden=true;box.append(close);
    const title=document.createElement('h2');title.textContent=model.unit.name;box.append(title);
    for(const line of [`费用 ${loadoutCost(this.data,model.unit.id,kit)} · CD ${respawnSeconds(this.data,model.unit.id,kit)}秒`,`耐久 ${model.unit.stats.hp} · EN ${model.unit.stats.en??model.unit.en??'—'}`,equipmentName(model,kit)]){const p=document.createElement('p');p.textContent=line;box.append(p);}box.hidden=false;
  }
  close() {
    this.panelInfo.hidden=true;
    this.startAnimation?.cancel(); this.startAnimation = null;
    this.time = 0;
    this.spawnId = "base";
    this.markers = [];
    this.cutin.querySelector("strong").textContent = "";
    delete this.cutin.dataset.result;
    this.results.querySelector("h1").textContent = "";
    this.results.querySelector("tbody").replaceChildren();
    for (const id of ["resultTeams","returnCountdown","killToast","sortieCards"])
      document.getElementById(id).replaceChildren();
    document.getElementById("returnLobby").hidden = true;
    this.me = null;
    this.phase = null;
    this.rosterKey = null;
    this.readyDeath = null;
    this.panel.hidden =
      this.results.hidden =
      this.button.hidden =
      this.cutin.hidden =
        true;
    document.getElementById("killToast").hidden = true;
    for(const id of ["battleFade","battleStartCutin","selectionCountdown"])document.getElementById(id).hidden=true;
    this.feedKey = null;
    this.killSeen.clear();
    this.killToastUntil = 0;
    document.getElementById("killFeed").replaceChildren();
  }
  present(state,time){
    const intro=(state.match.introElapsed||0)+Math.max(0,time-state.time);
    const start=document.getElementById("battleStartCutin"),fade=document.getElementById("battleFade");
    const showing = !state.match.ended && intro >= 14 && intro < 16.5;
    start.hidden = !showing;
    if(showing && !this.startAnimation){
      this.startAnimation=start.animate([{opacity:0,offset:0},{opacity:1,offset:.2},{opacity:1,offset:.8},{opacity:0,offset:1}],{duration:2500,fill:"both"});
      this.startAnimation.currentTime=(intro-14)*1000;
    }
    fade.style.opacity=String(state.match.ended?Math.min(1,((state.match.endElapsed||0)+Math.max(0,time-state.time))/3):intro<11?1:Math.max(0,1-(intro-11)/2));
  }
  update(state, me) {
    this.lastState=state;
    this.me = me;
    this.phase=state.match.phase;this.time=state.time;
    if(state.match.training&&me.awaitingSortie&&this.panel.hidden)this.open();
    if (!this.panel.hidden && me.deploymentRoster && this.rosterKey !== JSON.stringify(me.deploymentRoster.map(c => [c.unit,c.kit]))) this.open();
    const intro=state.match.introElapsed||0,selection=this.phase==="selection",preparing=!!this.phase&&this.phase!=="active";
    const fade=document.getElementById("battleFade"),start=document.getElementById("battleStartCutin"),count=document.getElementById("selectionCountdown");
    count.hidden=true;
    const confirm=document.getElementById("confirmDeployment");
    const choices=this.available(),available=choices.length>0;
    if(me.hp<=0&&!choices.some(c=>c.formationSlot===this.selectedIndex)&&available){this.selectedIndex=choices[0].formationSlot;this.selected=choices[0].unit;this.syncChoice();}
    for(const card of document.querySelectorAll("#sortieCards button")){
      const index=Number(card.dataset.formationSlot),left=Math.max(0,(me.unitReadyAt?.[index]||0)-state.time);
      const blocked=!allowedInFactionBattle(unitData(this.data,card.dataset.unit).unit,state.match.factionRules,me.team);
      card.disabled=left>0||blocked;card.classList.toggle("selected",index===this.selectedIndex);
      card.querySelector(".unit-ready-countdown").textContent=blocked?"不符合阵营规则":left>0?`\u6574\u5907\u4e2d ${Math.ceil(left)}秒`:"";
    }
    if(!selection&&me.hp<=0&&me.dead<=0&&available&&this.readyDeath!==me.clipStart){this.readyDeath=me.clipStart;this.syncChoice();}
    confirm.disabled=selection||!available||me.dead>0;confirm.classList.toggle("opening",selection&&available);
    confirm.textContent=selection?`\u5f00\u59cb\u524d${Math.max(0,Math.ceil(10-intro))}\u79d2`:`\u786e\u8ba4\u51fa\u51fb${available&&me.hp<=0&&me.dead<=0&&!state.match.training?"-"+Math.ceil(me.deployRemaining??30):""}`;

    const ended = state.match.ended;
    const elapsed = state.match.endElapsed || 0;
    fade.hidden=!ended&&(!preparing||intro>=13);
    fade.style.zIndex=selection?"17":"19";
    fade.style.opacity=String(ended?Math.min(1,elapsed/3):intro<11?1:Math.max(0,1-(intro-11)/2));
    this.results.hidden = !ended || elapsed < 5;
    this.cutin.hidden = !ended || elapsed >= 5;
    const winner =
      state.match.gauge[0] === state.match.gauge[1]
        ? null
        : state.match.gauge[0] > state.match.gauge[1]
          ? 0
          : 1;
    const verdict =
      winner == null
        ? "\u5e73\u5c40"
        : winner === me.team
          ? "\u80dc\u5229"
          : "\u5931\u8d25";
    this.cutin.dataset.result =
      winner == null ? "draw" : winner === me.team ? "win" : "loss";
    this.cutin.querySelector("strong").textContent = ended ? verdict : "";
    document.getElementById("returnLobby").hidden =
      !ended || elapsed < 5 || !this.actions.isHost?.();
    if (ended) {
      this.panel.hidden = this.button.hidden = true;
      this.results.querySelector("h1").textContent = verdict;
      const teams = document.getElementById("resultTeams");
      teams.replaceChildren();
      for (let team = 0; team < 2; team++) {
        const row = document.createElement("div"),
          fill = document.createElement("i"),
          label = document.createElement("span"),
          value = document.createElement("b");
        row.className = "result-team";
        fill.style.width = `${Math.max(0, Math.min(100, state.match.gauge[team] / (state.match.maxGauge?.[team]??5000)*100))}%`;
        label.textContent = `${team ? "B" : "A"}  ${winner == null ? "\u5e73\u5c40" : winner === team ? "\u80dc\u5229" : "\u5931\u8d25"}`;
        value.textContent = `${Math.round(state.match.gauge[team])} / ${Math.round(state.match.maxGauge?.[team]??5000)}`;
        row.append(fill, label, value);
        teams.append(row);
      }
      const body = this.results.querySelector("tbody");
      body.replaceChildren();
      for (const a of [...state.actors].sort(
        (a, b) =>
          a.team - b.team || (b.score||0) - (a.score||0) || b.kills - a.kills,
      )) {
        const row = document.createElement("tr");
        row.style.color = a.team ? "#ff8c93" : "#82cfff";
        for (const value of [
          a.team ? "B" : "A",
          a.name || a.id,
          a.kills,
          a.deaths || 0,
          a.assists || 0,
          a.score || 0,
        ]) {
          const td = document.createElement("td");
          if(value===(a.name||a.id))td.translate=false;td.textContent = value;
          row.append(td);
        }
        body.append(row);
      }
      document.getElementById("returnCountdown").textContent =
        `${Math.ceil(state.match.returnRemaining ?? 30)} 秒后返回房间`;
    } else if(preparing){
      this.button.hidden=true;
      if(selection){if(this.panel.hidden)this.open();}else this.panel.hidden=true;
    } else {
      if (me.hp > 0) this.panel.hidden = true;
      this.button.hidden = me.hp > 0 || me.dead > 0 || !this.panel.hidden;
    }
    const toast = document.getElementById("killToast");
    for (const event of state.events || [])
      if (
        ["kill", "capture", "assist", "hqScore"].includes(event.type) &&
        event.actor === me.id &&
        !this.killSeen.has(event.id)
      ) {
        this.killSeen.add(event.id);
        if (state.time - event.t > 1) continue;
        this.killToastUntil = state.time + 2.5;
        toast.textContent = `${event.type === "hqScore" ? "攻击主基地" : event.type === "capture" ? "占领" : event.type === "assist" ? "助攻" : "击破"} +${event.points}`;
        toast.style.animation = "none";
        void toast.offsetWidth;
        toast.style.animation = "killReveal 2.5s ease-out both";
      }
    toast.hidden = ended || !(state.time < (this.killToastUntil || 0));
    const death = document.getElementById("death");
    death.hidden = ended || me.hp > 0 || me.dead <= 0;
    death.textContent = `等待复活中 ${Math.ceil(me.dead)}`;
    const feed = document.getElementById("killFeed");
    const entries = (state.killFeed || []).filter(k => state.time - k.t < 10);
    const feedKey = JSON.stringify(entries);
    if (feedKey !== this.feedKey) {
      this.feedKey = feedKey;
      feed.replaceChildren();
      for (const k of entries) {
      const row = document.createElement("div");
      const name = (value, team) => {
        const s = document.createElement("span");
        s.translate=false;s.textContent = value;
        s.style.color = team ? "#ff7d86" : "#72c7ff";
        return s;
      };
      const icon = document.createElement("img");
      if (k.icon) icon.src = assetUrl(k.icon);
      row.append(name(k.killer, k.team), icon, name(k.victim, k.victimTeam));
      feed.append(row);
      }
    }
    if(this.panel.hidden)this.panelInfo.hidden=true;
    if (!this.panel.hidden) {
      const source=document.getElementById('chatLog'),log=document.getElementById('sortieChatLog');
      if(source&&this.chatKey!==source.textContent){this.chatKey=source.textContent;log.replaceChildren(...[...source.children].map(c=>c.cloneNode(true)));log.scrollTop=log.scrollHeight;}
      this.panel.querySelector('.sortie-units h3').textContent=`可选单位（${document.getElementById('sortieCards').children.length}）`;
      const c = document.getElementById("deploymentMap"),
        ctx = c.getContext("2d"),
        map = this.data.battleMap;
      const scroll=c.parentElement;
      const now=performance.now();
      if(!this.mapSnapshot||now-(this.mapSnapshotAt??-Infinity)>=1000||this.mapSnapshotMap!==map){this.mapSnapshot={actors:(state.actors||[]).map(a=>({...a})),points:(state.points||[]).map(p=>({...p}))};this.mapSnapshotAt=now;this.mapSnapshotMap=map;}
      const snapshot=this.mapSnapshot;
      const scale = Math.min(Math.min(Math.max(1,scroll.clientWidth)/map.width,Math.max(1,scroll.clientHeight)/map.height)*this.mapZoom.zoom,4096/Math.max(map.width,map.height)),ox=0,oy=0;
      const width=Math.floor(map.width*scale),height=Math.floor(map.height*scale);
      if(c.width!==width||c.height!==height){c.width=width;c.height=height;c.style.width=width+'px';c.style.height=height+'px';}
      const paintKey=[width,height,this.mapSnapshotAt,this.spawnId,me.team].join(':');
      if(this.mapPaintKey===paintKey)return;this.mapPaintKey=paintKey;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(
        this.mapCanvas,
        ox,
        oy,
        map.width * scale,
        map.height * scale,
      );
      for(const a of snapshot.actors){
        if(a.hp<=0||a.awaitingSortie)continue;
        ctx.fillStyle=a.id===me.id?'#6dff95':a.team===me.team?'#60c8ff':'#ff626e';
        ctx.strokeStyle='#071820';ctx.lineWidth=1.5;ctx.beginPath();
        ctx.arc(ox+a.x*scale,oy+a.y*scale,a.id===me.id?6:4,0,Math.PI*2);ctx.fill();ctx.stroke();
      }
      this.markers = [
        ...mapBases(map).map((p) => ({...p,base:true})),
        ...(snapshot.points || []).map((p,i)=>({...p,number:i+1})),
      ].map((p) => ({ ...p, px: ox + p.x * scale, py: oy + p.y * scale }));
      if (
        !this.markers.some((p) => p.id === this.spawnId && p.owner === me.team)
      )
        this.spawnId = resolveDeployment(map,state.points||[],me.team)?.id||"base";
      if(this.centerDeploymentMap){const focus=this.markers.find(p=>p.id===this.spawnId)||this.markers.find(p=>p.owner===me.team);if(focus){scroll.scrollLeft=focus.px-scroll.clientWidth/2;scroll.scrollTop=focus.py-scroll.clientHeight/2;}this.centerDeploymentMap=false;}
      for (const p of this.markers) {
        ctx.fillStyle =
          p.owner == null
            ? "#bbb"
            : p.owner === me.team
              ? "#51cfff"
              : "#ff6a79";
        if(p.base)drawBaseZone(ctx,p.px,p.py,baseZoneRadius(map,p)*scale,ctx.fillStyle);
        drawMapMarker(ctx,p.px,p.py,17,p.base,p.number,ctx.fillStyle,p.id===this.spawnId);
      }
      refreshMapRadar(scroll.parentElement);
    }
  }
}
