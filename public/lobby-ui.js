import {formationLoadouts} from './catalog.js';
import {formationEligibility,UNIT_COST_OPTIONS,FORMATION_COST_OPTIONS} from './formation-rules.js';
import {factionRules,teamFactionName} from './faction-rules.js';
import { teamCapacity, initialTeamStrength } from "./room-limits.js";
import { clientConfig, serverEndpoint, assetUrl } from "./assets.js";
import {avatarURL} from "./player-avatar.js";
const $ = (id) => document.getElementById(id);
export class LobbyUI {
  constructor(data, mapCanvas, actions) {
    Object.assign(this, { data, mapCanvas, actions, probes: new Set() });
    $("openBattle").onclick = () => $("battleChoice").showModal();
    $("createOfflineRoom").onclick = () => {
      this.creatingOffline = true;
      $("battleChoice").close();
      this.createDialog();
    };
    $("openServers").onclick = () => {
      $("battleChoice").close();
      $("serverConnect").showModal();
      this.checkStatuses();
    };
    $("createRoom").onclick = () => {
      this.creatingOffline = false;
      this.createDialog();
    };
    $("confirmCreateRoom").onclick = () => {
      const name = $("roomName").value.trim();
      if (!name) {
        $("roomName").focus();
        return;
      }
      $("roomCreate").close();
      actions.create(name, this.creatingOffline);
    };
    for(const [id,values] of [['roomUnitCost',UNIT_COST_OPTIONS],['roomFormationCost',FORMATION_COST_OPTIONS]])for(const value of values){const o=document.createElement('option');o.value=value;o.textContent=value?String(value):'\u4e0d\u9650';$(id).append(o);}
    for (const b of document.querySelectorAll("[data-close]"))
      b.onclick = () => $(b.dataset.close).close();
    $("serverConnect").addEventListener("close", () => this.stopProbes());
    $("refreshServerStatus").onclick = () => this.checkStatuses();
    $("disconnectLobby").onclick = () => actions.disconnect();
    this.fillAIButtons=[0,1].map(team=>{const b=document.createElement("button");b.id=team?"fillEnemyAI":"fillAllyAI";b.textContent="\u8865\u6ee1 AI";b.onclick=()=>actions.addBot(team,true);return b;});
    this.aiButtons=[$("addAllyAI"),$("addEnemyAI")];
    $("addEnemyAI").onclick = () => actions.addBot(1);
    $("addAllyAI").onclick = () => actions.addBot(0);
    $("removeAllAI").onclick=()=>actions.removeAllBots();
    for(const key of ['roomSubmode','roomFactionRestriction','roomUnitCost','roomFormationCost'])$(key).onchange=()=>actions.rules({submode:$('roomSubmode').value,factionRestriction:$('roomFactionRestriction').value==='on',unitCostLimit:Number($('roomUnitCost').value),formationCostLimit:Number($('roomFormationCost').value)});
    this.teamPages=[0,0];
    $("roomDetails").onclick=()=>$("roomRulesDialog").showModal();
    if(mapCanvas){
      const canvas=$("roomMapPreview"),ctx=canvas.getContext('2d');
      const ratio=Math.min(canvas.width/mapCanvas.width,canvas.height/mapCanvas.height);
      ctx.fillStyle='#0b1c25';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(mapCanvas,(canvas.width-mapCanvas.width*ratio)/2,(canvas.height-mapCanvas.height*ratio)/2,mapCanvas.width*ratio,mapCanvas.height*ratio);
    }
    $("roomMapName").textContent=data.battleMap?.name||'城市对战';
    $("roomFooterSummary").textContent='阵营战 / '+($("roomMapName").textContent);
    this.configReady = clientConfig().then((config) => {
      this.config = config;
      this.buildPresets();
    });
  }
  createDialog() {
    $("roomCreateTitle").textContent = this.creatingOffline
      ? "创建离线房间"
      : "创建多人房间";
    $("roomName").value =
      ($("pilotName").value || "玩家").slice(0, 24) + "的房间";
    $("roomCreate").showModal();
  }
  buildPresets() {
    $("presetServers").replaceChildren();
    for (const p of this.config.presetServers) {
      const b = document.createElement("button");
      b.className = "preset-server";
      b.dataset.server = p.id;
      const title = document.createElement("strong");
      title.textContent = p.name;
      const status = document.createElement("small");
      status.id = `preset-${p.id}`;
      status.textContent = "未检测";
      b.append(title, status);
      b.onclick = () => {
        this.actions.connect(p.address, p.name);
      };
      $("presetServers").append(b);
    }
  }
  stopProbes() {
    for (const cancel of [...this.probes]) cancel();
  }
  async checkStatuses() {
    await this.configReady;
    this.stopProbes();
    for (const preset of this.config.presetServers) {
      const label = $(`preset-${preset.id}`);
      label.textContent = "检测中…";
      let peer,
        timer,
        done = false,
        start;
      const finish = (text) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        this.probes.delete(cancel);
        if (text) label.textContent = text;
        if (peer) {
          peer.onopen = peer.onmessage = peer.onerror = peer.onclose = null;
          peer.close();
        }
      };
      const cancel = () => finish(null);
      this.probes.add(cancel);
      try {
        peer = new WebSocket(serverEndpoint(preset.address));
        timer = setTimeout(() => finish("离线"), 4000);
        peer.onopen = () => {
          start = performance.now();
          peer.send(JSON.stringify({ type: "list_rooms", statusOnly: true }));
        };
        peer.onmessage = (e) => {
          const m = JSON.parse(e.data);
          if (m.type === "rooms")
            finish(
              `在线　玩家 ${m.onlinePlayers ?? "—"}　延迟 ${Math.round(performance.now() - start)} ms`,
            );
        };
        peer.onerror = peer.onclose = () => finish("离线");
      } catch {
        finish("无法连接");
      }
    }
  }
  connected(address) {
    $("serverConnect").close();
    $("battleEntry").hidden = true;
    $("networkLobby").hidden = false;
    $("connectedServer").textContent = address;
    $("serverStatus").textContent = "";
  }
  disconnected() {
    this.stopProbes();
    $("networkLobby").hidden = true;
    $("battleEntry").hidden = false;
  }
  room(room, id) {
    const previous=this.members;
    if(this.memberRoom===room.name&&previous){for(const p of room.players)if(!p.bot&&!previous.has(p.id))this.actions.roomNotice?.(`${p.name} 加入了房间`);for(const [pid,name]of previous)if(!room.players.some(p=>p.id===pid))this.actions.roomNotice?.(`${name} 退出了房间`);}
    else this.actions.roomNotice?.(`${room.players.find(p=>p.id===id)?.name||'玩家'} 加入了房间`);
    this.memberRoom=room.name;this.members=new Map(room.players.filter(p=>!p.bot).map(p=>[p.id,p.name]));
    if(!room.players.some(p=>p.bot)&&this.currentRoom?.players.some(p=>p.bot))this.teamPages=[0,0];
    const capacity=teamCapacity(room.mapId);
    this.currentRoom=room;this.currentId=id;
    const rules=factionRules(room.rules);$('roomSubmode').value=rules.submode;$('roomFactionRestriction').value=rules.factionRestriction?'on':'off';
    for(const key of ['roomSubmode','roomFactionRestriction','roomUnitCost','roomFormationCost'])$(key).disabled=room.host!==id||room.playing;
    $('roomUnitCost').value=rules.unitCostLimit;$('roomFormationCost').value=rules.formationCostLimit;
    const me=room.players.find(p=>p.id===id),eligibility=me&&formationEligibility(this.data,formationLoadouts(this.data,me.loadout||{}),rules,me.team),empty=eligibility&&!eligibility.entries.some(c=>c.unit),invalid=eligibility&&(eligibility.invalid||empty);
    $('formationInvalidNotice').textContent=empty?'\u7f16\u7ec4\u4e3a\u7a7a\uff0c\u8bf7\u5148\u914d\u7f6e\u5355\u4f4d':'\u7f16\u7ec4\u4e0d\u5408\u6cd5';
    $('formationInvalidNotice').hidden=!invalid;$('roomFormation').classList.toggle('formation-needs-fix',!!invalid);
    $('roomFactionSummary').replaceChildren();for(const team of [0,1]){const label=document.createElement('span');label.className='faction-team-'+team;label.textContent=`${team?'♜ B':'◇ A'}队：${teamFactionName(rules,team)}`;$('roomFactionSummary').append(label);}
    const note=document.createElement('small');note.textContent=rules.factionRestriction?'仅可使用所属阵营单位':'阵营限制关闭';$('roomFactionSummary').append(note);


    const roomTitle=document.createElement('span');roomTitle.translate=false;roomTitle.textContent=room.name;
    $("currentRoomName").replaceChildren(document.createTextNode((room.local?'离线房间':'多人房间')+' / '),roomTitle);
    if(this.roomKey!==room.name){this.teamPages=[0,0];this.roomKey=room.name;}
    $("roomPopulation").textContent=`房间人数 ${room.players.length} / ${capacity*2}`;
    $("roomStrength").textContent=String(initialTeamStrength(room.players));
    $("removeAllAI").disabled=room.host!==id||room.playing||!room.players.some(p=>p.bot);
    $("roster").replaceChildren();
    for (let team = 0; team < 2; team++) {
      const group = document.createElement("section");
      group.className = `team-slot team-${team}`;
      const h = document.createElement("h3");
      h.textContent = `队伍 ${team ? "B" : "A"}  ${room.players.filter((p) => p.team === team).length} / ${capacity}`;
      const header=document.createElement("div");header.className="team-header";
      const join=document.createElement("button");join.textContent="加入";join.dataset.joinTeam=team;
      join.disabled=room.playing || room.players.find(p=>p.id===id)?.team===team || room.players.filter(p=>p.team===team).length>=capacity;
      join.onclick=()=>this.actions.joinTeam(team);
      const add=this.aiButtons[team];add.textContent="+ AI";
      const badge=document.createElement('span');badge.className='team-faction-badge';badge.textContent=teamFactionName(rules,team);h.append(badge);
      header.append(h,join,add,this.fillAIButtons[team]);group.append(header);
      const list=document.createElement("div");list.className="team-members";group.append(list);
      const players=room.players.filter(p=>p.team===team),pageSize=6,page=this.teamPages[team]=Math.min(this.teamPages[team],Math.ceil(capacity/pageSize)-1);
      for (const player of players.slice(page*pageSize,(page+1)*pageSize)) {
        const row = document.createElement("div");
        row.className = "room-player";
        const icon = document.createElement("img");
        icon.src = avatarURL(player.avatar);
        const name = document.createElement("strong");
        const playerName=document.createElement("span");playerName.translate=false;playerName.textContent=player.name;name.append(playerName);if(player.id===room.host)name.append(" · 房主");
        const info = document.createElement("small");
        const status=player.disconnected?'disconnected':player.id===room.host?'host':player.ready?'ready':'waiting';
        row.dataset.readyState=status;
        info.className='room-ready-badge';
        info.textContent={disconnected:'↻ 重连中',host:'★ 房主',ready:'✓ 已准备',waiting:'! 未准备'}[status];
        const text = document.createElement("div");
        text.append(name, info);
        row.append(icon, text);
        if (player.bot && room.host === id) {
          const remove = document.createElement("button");
          remove.textContent = "×";remove.title="移除 AI";
          remove.onclick = () => this.actions.removeBot(player.id);
          row.append(remove);
        }
        if(!player.bot && player.id!==room.host && room.host===id && !room.playing){
          const kick=document.createElement("button");kick.textContent="×";kick.title="踢出玩家";kick.dataset.kickPlayer=player.id;
          kick.onclick=()=>this.actions.kickPlayer(player.id);row.append(kick);
        }
        list.append(row);
      }
      const visible=players.slice(page*pageSize,(page+1)*pageSize).length;
      for(let i=visible;i<Math.min(pageSize,capacity-page*pageSize);i++){
        const empty=document.createElement('div');empty.className='room-player empty-seat';empty.textContent='+ 空席位';list.append(empty);
      }
      const pager=document.createElement('nav');pager.className='team-pager';pager.setAttribute('aria-label',`队伍 ${team?'B':'A'} 分页`);
      const previous=document.createElement('button'),next=document.createElement('button'),label=document.createElement('span');
      previous.textContent='◀';next.textContent='▶';label.textContent=`${page+1} / ${Math.ceil(capacity/pageSize)}`;
      previous.disabled=page===0;next.disabled=page>=Math.ceil(capacity/pageSize)-1;
      previous.onclick=()=>{this.teamPages[team]--;this.room(room,id);};next.onclick=()=>{this.teamPages[team]++;this.room(room,id);};
      pager.append(previous,label,next);group.append(pager);
      $("roster").append(group);
    }
    for (const [team, button] of [
      [0, "addAllyAI"],
      [1, "addEnemyAI"],
      [0, "fillAllyAI"],
      [1, "fillEnemyAI"],
    ])
      $(button).disabled =
        room.host !== id ||
        room.players.filter((p) => p.team === team).length >= capacity ||
        room.playing;
  }
}
