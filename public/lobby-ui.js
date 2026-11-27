import { TEAM_CAPACITY } from "./room-limits.js";
import { clientConfig, serverEndpoint, assetUrl } from "./assets.js";
import { unitData } from "./catalog.js";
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
    for (const b of document.querySelectorAll("[data-close]"))
      b.onclick = () => $(b.dataset.close).close();
    $("serverConnect").addEventListener("close", () => this.stopProbes());
    $("refreshServerStatus").onclick = () => this.checkStatuses();
    $("disconnectLobby").onclick = () => actions.disconnect();
    this.fillAIButtons=[0,1].map(team=>{const b=document.createElement("button");b.id=team?"fillEnemyAI":"fillAllyAI";b.textContent="\u8865\u6ee1 AI";b.onclick=()=>actions.addBot(team,true);return b;});
    this.aiButtons=[$("addAllyAI"),$("addEnemyAI")];
    $("addEnemyAI").onclick = () => actions.addBot(1);
    $("addAllyAI").onclick = () => actions.addBot(0);
    for (const [button, panel] of [
      ["roomSeatsTab", "roomSeats"],
      ["roomSettingsTab", "roomSettings"],
    ])
      $(button).onclick = () => {
        $("roomSeats").hidden = panel !== "roomSeats";
        $("roomSettings").hidden = panel !== "roomSettings";
        $("roomSeatsTab").classList.toggle("selected", panel === "roomSeats");
        $("roomSettingsTab").classList.toggle(
          "selected",
          panel === "roomSettings",
        );
      };
    const ctx = $("roomMapPreview").getContext("2d");
    ctx.drawImage(mapCanvas,112,0,336,420);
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
      ($("pilotName").value || "PLAYER").slice(0, 24) + "的房间";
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
              `在线　玩家 ${m.onlinePlayers ?? "—"}　PING ${Math.round(performance.now() - start)} ms`,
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
    $("currentRoomName").textContent =
      `${room.local ? "离线房间" : "多人房间"} / ${room.name}`;
    $("roster").replaceChildren();
    for (let team = 0; team < 2; team++) {
      const group = document.createElement("section");
      group.className = `team-slot team-${team}`;
      const h = document.createElement("h3");
      h.textContent = `队伍 ${team ? "B" : "A"}  ${room.players.filter((p) => p.team === team).length} / ${TEAM_CAPACITY}`;
      const header=document.createElement("div");header.className="team-header";
      const join=document.createElement("button");join.textContent="\u52a0\u5165\u961f\u4f0d";join.dataset.joinTeam=team;
      join.disabled=room.playing || room.players.find(p=>p.id===id)?.team===team || room.players.filter(p=>p.team===team).length>=TEAM_CAPACITY;
      join.onclick=()=>this.actions.joinTeam(team);
      const add=this.aiButtons[team];add.textContent="\u6dfb\u52a0 AI";
      header.append(h,join,add,this.fillAIButtons[team]);group.append(header);
      const list=document.createElement("div");list.className="team-members";group.append(list);
      for (const player of room.players.filter((p) => p.team === team)) {
        const row = document.createElement("div");
        row.className = "room-player";
        const model = unitData(this.data, player.loadout?.unit || "RGM_79");
        const icon = document.createElement("img");
        icon.src = assetUrl(
          `units/${model.unit.id}/${model.unit.materials.textures[model.unit.materials.icon]}`,
        );
        const name = document.createElement("strong");
        name.textContent =
          player.name + (player.id === room.host ? " · 房主" : "");
        const info = document.createElement("small");
        info.textContent = `${model.unit.name} · ${player.disconnected ? "重连中" : player.id === room.host ? "房主" : player.ready ? "已准备" : "未准备"}`;
        const text = document.createElement("div");
        text.append(name, info);
        row.append(icon, text);
        if (player.bot && room.host === id) {
          const remove = document.createElement("button");
          remove.textContent = "移除";
          remove.onclick = () => this.actions.removeBot(player.id);
          row.append(remove);
        }
        if(!player.bot && player.id!==room.host && room.host===id && !room.playing){
          const kick=document.createElement("button");kick.textContent="\u8e22\u51fa";kick.dataset.kickPlayer=player.id;
          kick.onclick=()=>this.actions.kickPlayer(player.id);row.append(kick);
        }
        list.append(row);
      }
      if (!room.players.some((p) => p.team === team)) {
        const empty = document.createElement("p");
        empty.textContent = "空席位";
        list.append(empty);
      }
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
        room.players.filter((p) => p.team === team).length >= TEAM_CAPACITY ||
        room.playing;
  }
}
