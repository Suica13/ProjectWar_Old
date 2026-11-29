import {equipmentName} from './weapon-loadout.js';
import {mapBases} from './deployment-points.js';
import {drawMapMarker} from "./map-markers.js";
import { costLabel, unitData, formationLoadouts } from "./catalog.js";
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
    document.head.append(style);
    document.getElementById("viewport").insertAdjacentHTML(
      "beforeend",
      `
      <section id="sortieOverlay" hidden><h2>选择出击地点</h2><div class="sortie-layout"><canvas id="deploymentMap" width="1100" height="820"></canvas><div id="sortieCards"></div></div><button id="confirmDeployment">确认出击</button></section>
      <button id="redeploy" hidden>打开重新出击面板</button><div id="killFeed"></div>
      <div id="battleFade" hidden></div><div id="battleStartCutin" hidden>BATTLE START</div><div id="selectionCountdown" hidden></div><div id="resultCutin" hidden><strong></strong></div><div id="killToast" hidden></div>
      <section id="resultsOverlay" hidden><h1>战斗结束</h1><div id="resultTeams"></div><table><thead><tr><th>队伍</th><th>玩家</th><th>击杀</th><th>死亡</th><th>伤害</th><th>得分</th></tr></thead><tbody></tbody></table><p id="returnCountdown"></p><button id="returnLobby" hidden>返回房间</button></section>`,
    );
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
    document.getElementById("deploymentMap").onclick = (e) => {
      const rect = e.target.getBoundingClientRect();
      const x = ((e.clientX - rect.left) / rect.width) * 1100,
        y = ((e.clientY - rect.top) / rect.height) * 820;
      const marker = this.markers?.find(
        (p) => Math.hypot(p.px - x, p.py - y) < 30 && p.owner === this.me.team,
      );
      if (marker) {
        this.spawnId = marker.id;this.syncChoice();
        if(this.phase==="selection")this.deploy({unit:this.selected,kit:this.kit(this.selected),formationSlot:this.selectedIndex},this.spawnId);
      }
    };
  }
  available(){return (this.me?.deploymentRoster??formationLoadouts(this.data,this.base.profile)).map((c,formationSlot)=>({...c,formationSlot})).filter(c=>c.unit&&(this.me?.unitReadyAt?.[c.formationSlot]||0)<=(this.time||0));}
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
      text.textContent = `${u.name}  ${costLabel(this.data,id,this.kit(id,index))}`;
      const detail = document.createElement("small");
      detail.textContent = `${{ raid: "突击", general: "泛用", support: "支援", normal: "一般" }[u.combatRole]} · ${equipmentName(unitData(this.data,id),this.kit(id,index))}`;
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
  close() {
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
      card.disabled=left>0;card.classList.toggle("selected",index===this.selectedIndex);
      card.querySelector(".unit-ready-countdown").textContent=left>0?`\u6574\u5907\u4e2d ${Math.ceil(left)}S`:"";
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
        value.textContent = `${state.match.gauge[team]} / ${state.match.maxGauge?.[team]??5000}`;
        row.append(fill, label, value);
        teams.append(row);
      }
      const body = this.results.querySelector("tbody");
      body.replaceChildren();
      for (const a of [...state.actors].sort(
        (a, b) =>
          a.team - b.team || b.kills - a.kills || b.damageDealt - a.damageDealt,
      )) {
        const row = document.createElement("tr");
        row.style.color = a.team ? "#ff8c93" : "#82cfff";
        for (const value of [
          a.team ? "B" : "A",
          a.name || a.id,
          a.kills,
          a.deaths || 0,
          Math.round(a.damageDealt || 0),
          a.score || 0,
        ]) {
          const td = document.createElement("td");
          td.textContent = value;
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
        ["kill", "capture"].includes(event.type) &&
        event.actor === me.id &&
        !this.killSeen.has(event.id)
      ) {
        this.killSeen.add(event.id);
        if (state.time - event.t > 1) continue;
        this.killToastUntil = state.time + 2.5;
        toast.textContent = `${event.type === "capture" ? "\u5360\u9886" : "\u51fb\u7834"} +${event.points}`;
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
        s.textContent = value;
        s.style.color = team ? "#ff7d86" : "#72c7ff";
        return s;
      };
      const icon = document.createElement("img");
      if (k.icon) icon.src = assetUrl(k.icon);
      row.append(name(k.killer, k.team), icon, name(k.victim, k.victimTeam));
      feed.append(row);
      }
    }
    if (!this.panel.hidden) {
      const c = document.getElementById("deploymentMap"),
        ctx = c.getContext("2d"),
        map = this.data.battleMap;
      const scale = Math.min(1080 / map.width, 800 / map.height),
        ox = (1100 - map.width * scale) / 2,
        oy = 10;
      ctx.clearRect(0, 0, 1100, 820);
      ctx.drawImage(
        this.mapCanvas,
        ox,
        oy,
        map.width * scale,
        map.height * scale,
      );
      this.markers = [
        ...mapBases(map).map((p) => ({...p,base:true})),
        ...(state.points || []).map((p,i)=>({...p,number:i+1})),
      ].map((p) => ({ ...p, px: ox + p.x * scale, py: oy + p.y * scale }));
      if (
        !this.markers.some((p) => p.id === this.spawnId && p.owner === me.team)
      )
        this.spawnId = this.markers.find(p=>p.base&&p.owner===me.team)?.id||"base";
      for (const p of this.markers) {
        ctx.fillStyle =
          p.owner == null
            ? "#bbb"
            : p.owner === me.team
              ? "#51cfff"
              : "#ff6a79";
        drawMapMarker(ctx,p.px,p.py,17,p.base,p.number,ctx.fillStyle,p.id===this.spawnId);
      }
    }
  }
}
