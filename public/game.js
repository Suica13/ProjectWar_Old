import { drawRoleBadge } from "./unit-badge.js";
import { Spectator } from "./spectator.js";
import { loadBattleMap, drawBattleMap } from "./battle-map.js";
import { settings, volume, saveSettings } from "./settings.js";
import { unitData } from "./catalog.js";
import {
  World,
  weaponTuning,
  lockAimPoint,
  TUNING,
  movementVelocity,
  wrap,
} from "./simulation.js";
import { muzzlePosition, drawActor, loadImages } from "./skeleton.js";
import { loadEffects, CombatEffects, drawProjectile } from "./effects.js";
import { BattleAudio } from "./audio.js";
import { assetUrl, loadUnitData, serverAddress } from "./assets.js";
import { BaseUI, primarySlot } from "./base-ui.js";
import { SortieUI } from "./sortie-ui.js";
import { LobbyUI } from "./lobby-ui.js";
import { randomBot } from "./ai.js";
import { serverEndpoint } from "./assets.js";
let lobbyUI,
  botSerial = 0,
  pingAt = 0,
  onlinePlayers = 0,
  serverPing = null;
let sortieUI;
const $ = (id) => document.getElementById(id),
  canvas = $("game"),
  ctx = canvas.getContext("2d"),
  view = $("viewport");
const W = 1920,
  H = 1080,
  anchor = { x: 960, y: 640 };
let scale = 1;
let mapCanvas;
let cameraZoom = 0.75;
const spectator = new Spectator();
let cameraAnchor = null;
const cursor = { x: 960, y: 380 };
function resize() {
  const width = document.documentElement.clientWidth;
  const height = document.documentElement.clientHeight;
  scale = Math.min(width / W, height / H);
  view.style.transform = `scale(${scale})`;
  view.style.position = "fixed";
  view.style.margin = "0";
  view.style.transformOrigin = "0 0";
  view.style.left = `${(width - W * scale) / 2}px`;
  view.style.top = `${(height - H * scale) / 2}px`;
}
addEventListener("resize", resize);
resize();
let data,
  base,
  images,
  effectImages,
  effects,
  audio,
  state = null,
  previous = null,
  received = 0,
  id = null,
  ws = null,
  started = false,
  slot = 1,
  aim = -Math.PI / 2,
  lock = null,
  mouseDown = false,
  retry = null;
const keys = new Set();
let visualTime = 0,
  lastFrame = performance.now(),
  fps = 60;
function resetInput() {
  clearPads();
  keys.clear();
  mouseDown = false;
  audio?.silence();
}
let localWorld = null,
  localAccumulator = 0,
  room = null;
const music = new Audio();
music.volume = 0.25;
let musicTrack = null;
let musicMode = null;
function randomTrack(tracks) {
  const choices = tracks.filter((track) => track !== musicTrack);
  return choices[Math.floor(Math.random() * choices.length)] || tracks[0];
}
function playMusic(index) {
  const select = $("musicSelect");
  select.replaceChildren(
    ...data.music.map((track, i) => {
      const option = document.createElement("option");
      option.value = i;
      option.textContent = track.split("/").pop().replace(".mp3", "");
      return option;
    }),
  );
  musicTrack = index == null ? randomTrack(data.music) : data.music[index];
  musicMode = "battle";
  select.value = String(data.music.indexOf(musicTrack));
  music.loop = false;
  music.src = assetUrl(musicTrack);
  music.play().catch(() => {});
}
function playMenuMusic(next = false) {
  if (!data?.menuMusic || started) return;
  if (musicMode !== "menu" || next) {
    const tracks = Array.isArray(data.menuMusic)
      ? data.menuMusic
      : [data.menuMusic];
    musicTrack = randomTrack(tracks);
    musicMode = "menu";
    music.src = assetUrl(musicTrack);
  }
  music.loop = false;
  music.play().catch(() => {});
}
document.addEventListener("pointerdown", () => {
  if (!started && music.paused) playMenuMusic();
});
music.onended = () => (started ? playMusic() : playMenuMusic(true));
$("musicSelect").onchange = () => playMusic(Number($("musicSelect").value));
function openSettings() {
  resetInput();
  send();
  $("leaveBattle").hidden = !started;
  $("musicSelect").disabled = !started;
  $("battleMenu").showModal();
}
$("shellSettings").onclick = openSettings;
for (const [key, label] of Object.entries({
  master: "\u603b\u97f3\u91cf",
  music: "\u97f3\u4e50",
  sfx: "\u6218\u6597\u97f3\u6548",
  footsteps: "\u811a\u6b65\u4e0e\u843d\u5730",
  propulsion: "\u63a8\u8fdb\u5668",
})) {
  const row = document.createElement("label");
  const text = document.createElement("span");
  text.textContent = label;
  const input = document.createElement("input");
  input.type = "range";
  input.min = 0;
  input.max = 1;
  input.step = 0.01;
  input.value = settings[key];
  input.id = `volume-${key}`;
  input.oninput = () => {
    settings[key] = Number(input.value);
    saveSettings();
    music.volume = volume("music");
  };
  row.append(text, input);
  $("audioSettings").append(row);
}
music.volume = volume("music");
$("dynamicShadows").checked = settings.shadows;
$("dynamicShadows").onchange = (e) => {
  settings.shadows = e.target.checked;
  saveSettings();
};
const blocked = () =>
  !started ||
  !sortieUI?.panel.hidden ||
  state?.match.ended ||
  state?.actors.find((a) => a.id === id)?.hp <= 0 ||
  $("inspector").open ||
  $("battleMenu").open ||
  document.activeElement?.tagName === "INPUT";
const touch = { x: 0, y: 0, fire: false, boost: false };
const heldPads = new Map();
const touchScreen = matchMedia("(any-pointer: coarse)");
function clearPads() {
  for (const [pad, pointer] of heldPads) {
    if (pad.hasPointerCapture(pointer)) pad.releasePointerCapture(pointer);
    pad.firstElementChild?.style.removeProperty("transform");
  }
  heldPads.clear();
  Object.assign(touch, { x: 0, y: 0, fire: false, boost: false });
}
function readPad(pad, event) {
  if (pad.id === "boostPad") {
    touch.boost = true;
    return;
  }
  const rect = pad.getBoundingClientRect();
  const x = (event.clientX - rect.left) * 2 / rect.width - 1;
  const y = (event.clientY - rect.top) * 2 / rect.height - 1;
  const distance = Math.hypot(x, y);
  const limit = Math.max(1, distance);
  pad.firstElementChild.style.transform =
    `translate(${x / limit * 55}%, ${y / limit * 55}%)`;
  if (pad.id === "movePad") {
    touch.x = Math.abs(x / limit) > 0.32 ? Math.sign(x) : 0;
    touch.y = Math.abs(y / limit) > 0.32 ? Math.sign(y) : 0;
  } else {
    touch.fire = distance > 0.25;
    if (touch.fire) {
      aim = Math.atan2(y, x);
      cursor.x = anchor.x + 400 * Math.cos(aim);
      cursor.y = anchor.y + 400 * Math.sin(aim);
    }
  }
}
for (const pad of [$("movePad"), $("aimPad"), $("boostPad")]) {
  pad.onpointerdown = (event) => {
    if (blocked() || heldPads.has(pad)) return;
    event.preventDefault();
    heldPads.set(pad, event.pointerId);
    pad.setPointerCapture(event.pointerId);
    readPad(pad, event);
    send();
  };
  pad.onpointermove = (event) => {
    if (heldPads.get(pad) !== event.pointerId || blocked()) return;
    readPad(pad, event);
    send();
  };
  pad.onpointerup = pad.onpointercancel = pad.onlostpointercapture = (event) => {
    if (heldPads.get(pad) !== event.pointerId) return;
    heldPads.delete(pad);
    pad.firstElementChild?.style.removeProperty("transform");
    if (pad.id === "movePad") touch.x = touch.y = 0;
    if (pad.id === "aimPad") touch.fire = false;
    if (pad.id === "boostPad") touch.boost = false;
    send();
  };
}
$("lockPad").onclick = () => {
  if (blocked()) return;
  toggleLock();
  send();
};
function transmit(msg) {
  if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}
function send() {
  const active = !blocked();
  const input = {
    type: "input",
    x: active ? (touch.x || Number(keys.has("KeyD")) - Number(keys.has("KeyA"))) : 0,
    y: active ? (touch.y || Number(keys.has("KeyS")) - Number(keys.has("KeyW"))) : 0,
    aim,
    slot,
    fire: active && (mouseDown || touch.fire),
    boost: active && (touch.boost || keys.has("ShiftLeft") || keys.has("ShiftRight")),
    guard: active && keys.has("Space"),
    reload: active && keys.has("KeyR"),
    secondary: active && keys.has("KeyQ"),
    skill: active && keys.has("KeyE"),
    lock,
  };
  if (localWorld) localWorld.input(id, input);
  else if (started) transmit(input);
}
function begin() {
  started = true;
  document.getSelection()?.removeAllRanges();
  $("start").hidden = true;
  audio.unlock().catch(console.error);
  playMusic();
  sortieUI.selected = base.profile.unit;
  sortieUI.open();
}
function acceptState(msg) {
  previous = state;
  state = msg;
  received = performance.now();
  if (lock && !state.actors.some((a) => a.id === lock && a.hp > 0)) lock = null;
}
function chat(name, message) {
  const line = document.createElement("div");
  line.textContent = `${name}: ${message}`;
  $("chatLog").append(line);
  while ($("chatLog").children.length > 60) $("chatLog").firstChild.remove();
  $("chatLog").scrollTop = 99999;
  if ($("roomChatLog")) {
    $("roomChatLog").append(line.cloneNode(true));
    while ($("roomChatLog").children.length > 60)
      $("roomChatLog").firstChild.remove();
    $("roomChatLog").scrollTop = 99999;
  }
}
function connect(address = $("serverAddress").value, presetName = null) {
  let endpoint;
  try {
    endpoint = serverEndpoint(address);
  } catch (e) {
    $("serverStatus").textContent = e.message;
    return;
  }
  if (ws) {
    ws.onclose = null;
    ws.close();
  }
  $("menuNotice").textContent = "CONNECTING...";
  try {
    ws = new WebSocket(endpoint);
    $("serverStatus").textContent = "连接中…";
  } catch (e) {
    $("serverStatus").textContent = e.message;
    return;
  }
  ws.onopen = () => {
    transmit({ type: "list_rooms" });
    $("createRoom").disabled = $("refreshRooms").disabled = false;
    $("baseStatus").textContent =
      "已连接 · " + (presetName || new URL(endpoint).host);
    lobbyUI.connected(presetName || new URL(endpoint).host);
    base.go("lobby");
    room = null;
    $("roomPanel").hidden = true;
    $("roomEmpty").hidden = false;
    pingAt = performance.now();
    transmit({ type: "ping" });
    localStorage.setItem("projectwar-server-address", $("serverAddress").value);
    $("menuNotice").textContent = "选择房间加入，或创建新房间";
  };
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type === "welcome") {
      id = m.id;
      effects.events.clear();
      effects.seen.clear();
      audio.silence();
    }
    if (m.type === "room") {
      const enteringRoom = !room || room.name !== m.name;
      room = m;
      if (enteringRoom) base.go("room");
      $("menuNotice").textContent = m.name;
      renderRoom(m);
    }
    if (m.type === "rooms") {
      base.rooms(m.rooms);
      onlinePlayers = m.onlinePlayers ?? 0;
      updateServerMetrics();
    }
    if (m.type === "pong") {
      serverPing = Math.round(performance.now() - pingAt);
      updateServerMetrics();
    }
    if (m.type === "started") {
      slot =
        base.profile.main === 0
          ? 0
          : (state?.actors.find((a) => a.id === id)?.primarySlot ??
            primarySlot(base.profile));
      begin();
      $("connection").textContent = "ONLINE / " + room.name;
    }
    if (m.type === "state") acceptState(m);
    if (m.type === "deployment" && m.ok) {
      slot = primarySlot({
        unit: sortieUI.selected,
        kit: sortieUI.kit(sortieUI.selected),
      });
      sortieUI.panel.hidden = true;
    }
    if (m.type === "returned") returnToRoom(m.destination || "room");
    if (m.type === "chat") chat(m.name, m.text);
    if (m.type === "error") $("menuNotice").textContent = m.message;
  };
  ws.onclose = () => {
    leave(false);
    $("menuNotice").textContent = "连接已断开，请重新连接";
  };
  ws.onerror = () =>
    ($("serverStatus").textContent = "连接失败，请检查服务器地址");
}
function leave(close = true) {
  lobbyUI?.disconnected();
  sortieUI?.close();
  resetInput();
  started = false;
  localWorld = null;
  state = previous = null;
  lock = null;
  slot = 1;
  aim = -Math.PI / 2;
  room = null;
  music.pause();
  playMenuMusic();
  effects.events.clear();
  effects.seen.clear();
  $("start").hidden = false;
  $("death").hidden = true;
  $("roomPanel").hidden = true;
  $("roomEmpty").hidden = false;
  $("createRoom").disabled = $("refreshRooms").disabled = true;
  $("baseStatus").textContent = "离线 · 待命";
  base?.go("lobby");
  $("launch").hidden = false;
  $("battleMenu").close();
  $("notice").textContent = "";
  if (close && ws) {
    ws.onclose = null;
    ws.close();
  }
  ws = null;
}
$("launch").onclick = () => {
  audio.unlock();
  connect();
};
$("ready").onclick = () => {
  if (room?.host === id) return;
  if (room?.local) {
    const p = room.players.find((p) => p.id === id);
    p.ready = !p.ready;
    p.loadout = { ...base.profile };
    renderRoom(room);
  } else transmit({ type: "ready" });
};
function joinRoom(name, create = false) {
  transmit({
    type: "join",
    room: name,
    name: $("pilotName").value,
    create,
    loadout: base.profile,
  });
}
$("createRoom").onclick = () => joinRoom($("roomName").value, true);
$("refreshRooms").onclick = () => transmit({ type: "list_rooms" });
$("roomPanel").insertAdjacentHTML(
  "beforeend",
  '<section class="room-chat"><h3>房间通讯</h3><div id="roomChatLog"></div><form id="roomChatForm"><input id="roomChatInput" maxlength="180" placeholder="输入房间消息"><button>发送</button></form></section>',
);
$("roomChatForm").onsubmit = (e) => {
  e.preventDefault();
  const text = $("roomChatInput").value.trim();
  if (text) {
    if (room?.local) chat($("pilotName").value, text);
    else transmit({ type: "chat", text });
  }
  $("roomChatInput").value = "";
};
$("sortie").onclick = () =>
  room?.local ? startLocal() : transmit({ type: "start" });
$("leaveRoom").onclick = () => {
  transmit({ type: "leave" });
  room = null;
  $("roomPanel").hidden = true;
  $("roomEmpty").hidden = false;
  base.go("lobby");
  transmit({ type: "list_rooms" });
};
$("leaveBattle").onclick = () => leave();
function renderRoom(m) {
  $("roomPanel").hidden = false;
  $("roomEmpty").hidden = true;
  lobbyUI?.room(m, id);
  $("sortie").disabled =
    m.host !== id ||
    !m.players.every((p) => p.id === m.host || p.ready) ||
    m.playing;
  $("ready").hidden = m.host === id;
  $("sortie").hidden = m.host !== id;
  $("ready").textContent = m.players.find((p) => p.id === id)?.ready
    ? "取消准备"
    : "准备";
}
function updateServerMetrics() {
  $("serverMetrics").textContent =
    `在线玩家 ${onlinePlayers}　PING ${serverPing == null ? "—" : serverPing + " ms"}`;
}
function createOfflineRoom(name, botCount = 0) {
  leave();
  id = "local-pilot";
  room = {
    local: true,
    name,
    host: id,
    playing: false,
    players: [
      {
        id,
        name: $("pilotName").value || id,
        team: 0,
        ready: false,
        loadout: { ...base.profile },
      },
    ],
  };
  for (let i = 0; i < botCount; i++)
    room.players.push(randomBot(data, ++botSerial));
  renderRoom(room);
  base.go("room");
}
function startLocal() {
  if (!room?.local || !room.players.every((p) => p.id === room.host || p.ready))
    return;
  localWorld = new World(data, false, data.battleMap);
  for (const p of room.players) {
    const a = localWorld.add(p.id, !!p.bot);
    a.team = p.team;
    localWorld.equip(a, p.loadout);
    a.name = p.name;
    localWorld.awaitDeployment(a);
    if (p.bot) localWorld.deploy(a.id, p.loadout);
  }
  slot = localWorld.actors.get(id).slot;
  room.playing = true;
  localWorld.muzzle = (a, s) =>
    muzzlePosition(data, a, s, localWorld.time, TUNING.scale);
  localAccumulator = 0;
  acceptState(localWorld.snapshot());
  begin();
  $("connection").textContent = "LOCAL / " + room.name;
}
function returnToRoom(destination = "room") {
  resetInput();
  started = false;
  localWorld = null;
  state = previous = null;
  sortieUI.close();
  $("death").hidden = true;
  $("start").hidden = false;
  $("battleMenu").close();
  base.go(destination);
  playMenuMusic();
  if (room?.local) {
    room.playing = false;
    room.players.find((p) => p.id === id).ready = false;
    renderRoom(room);
  }
}
$("menuButton").onclick = openSettings;
$("resume").onclick = () => $("battleMenu").close();
$("chatInput").onfocus = () => {
  resetInput();
  send();
};
$("chatForm").onsubmit = (e) => {
  e.preventDefault();
  const value = $("chatInput").value.trim();
  if (value) {
    if (localWorld) chat($("pilotName").value, value);
    else transmit({ type: "chat", text: value });
  }
  $("chatInput").value = "";
  $("chatInput").blur();
};
canvas.addEventListener("mousedown", (e) => {
  const me = state?.actors.find((a) => a.id === id);
  if (
    e.button === 0 &&
    started &&
    me?.hp <= 0 &&
    sortieUI?.panel.hidden &&
    !$("battleMenu").open
  ) {
    e.preventDefault();
    spectator.view(data, me, state.actors, visualTime, true);
    mouseDown = false;
    return;
  }
  if (blocked()) return;
  e.preventDefault();
  if (e.button === 0) {
    mouseDown = true;
  }
  if (e.button === 2) toggleLock();
  send();
});
addEventListener("mouseup", (e) => {
  if (e.button === 0) mouseDown = false;
  send();
});
document.addEventListener("selectstart", (e) => {
  if (started && !e.target.closest?.("input, textarea")) e.preventDefault();
});
canvas.addEventListener("dragstart", (e) => e.preventDefault());
canvas.addEventListener(
  "wheel",
  (e) => {
    if (!started || blocked()) return;
    e.preventDefault();
    cameraZoom = Math.max(
      0.5,
      Math.min(1.25, cameraZoom * Math.exp(-e.deltaY * 0.001)),
    );
  },
  { passive: false },
);
canvas.addEventListener("contextmenu", (e) => e.preventDefault());
addEventListener("mousemove", (e) => {
  if (!started || $("inspector").open || e.target !== canvas) return;
  const rect = canvas.getBoundingClientRect();
  cursor.x = (e.clientX - rect.left) / scale;
  cursor.y = (e.clientY - rect.top) / scale;
  if (Math.hypot(cursor.x - anchor.x, cursor.y - anchor.y) > 5)
    aim = Math.atan2(cursor.y - anchor.y, cursor.x - anchor.x);
});
addEventListener("keydown", (e) => {
  if (
    e.code === "Enter" &&
    started &&
    document.activeElement !== $("chatInput")
  ) {
    e.preventDefault();
    $("chatInput").focus();
    return;
  }
  if (blocked()) return;
  if (["Space", "Tab", "ArrowUp", "ArrowDown"].includes(e.code))
    e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code);
  if (["Digit1", "Digit2"].includes(e.code))
    slot =
      e.code === "Digit1"
        ? 0
        : (state?.actors.find((a) => a.id === id)?.primarySlot ??
          primarySlot(base.profile));
  send();
});
addEventListener("keyup", (e) => {
  keys.delete(e.code);
  send();
});
addEventListener("blur", () => {
  resetInput();
  send();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    resetInput();
    send();
  }
});
document.querySelectorAll("[data-slot]").forEach(
  (b) =>
    (b.onclick = () => {
      slot =
        Number(b.dataset.slot) === 0
          ? 0
          : (state?.actors.find((a) => a.id === id)?.primarySlot ??
            primarySlot(base.profile));
      send();
    }),
);
function toggleLock() {
  const me = state?.actors.find((a) => a.id === id);
  if (!me) return;
  if (lock) {
    lock = null;
    aim = Math.atan2(cursor.y - anchor.y, cursor.x - anchor.x);
    return;
  }
  const candidates = state.actors
    .filter(
      (a) =>
        a.id !== id &&
        a.team !== me.team &&
        a.hp > 0 &&
        Math.hypot(a.x - me.x, a.y - me.y) <
          ((unitData(data, me).unit.duel?.lockRange || 0) *
            (unitData(data, me).unit.duel?.worldScale || 0) ||
            TUNING.lockRange),
    )
    .map((a) => ({
      a,
      score:
        Math.abs(wrap(Math.atan2(a.y - me.y, a.x - me.x) - me.angle)) * 500 +
        Math.hypot(a.x - me.x, a.y - me.y) * 0.2,
    }))
    .sort((a, b) => a.score - b.score);
  lock = candidates[0]?.a.id || null;
  if (lock) audio.play(data.audio.lock, me, me, 0.4);
}
$("secondaryButton").onclick = () => {
  keys.add("KeyQ");
  send();
  keys.delete("KeyQ");
  send();
};
$("inspect").onclick = () => {
  resetInput();
  send();
  $("battleMenu").close();
  $("inspector").showModal();
};
$("closeInspect").onclick = () => $("inspector").close();
function text(t, x, y, size = 16, color = "#aec8d1", align = "center") {
  ctx.font = `${size}px "Segoe UI","Microsoft YaHei",sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(t, x, y);
}
function screen(a, me) {
  return {
    x: anchor.x + (a.x - me.x) * cameraZoom,
    y: anchor.y + (a.y - me.y) * cameraZoom,
  };
}
function updateHud(me) {
  const model = unitData(data, me);
  $("unitHudName").textContent = model.unit.id + " / " + model.unit.name;
  $("meleeWeaponName").textContent = model.weapons[0].name;
  $("secondaryWeaponName").textContent = model.weapons[2].name;
  for (const [key, max, label] of [
    ["hp", model.unit.stats.hp, "hp"],
    ["shield", model.unit.shield.hp, "shield"],
  ]) {
    $(`${label}Text`).textContent =
      `${Math.ceil(me[key]).toLocaleString()} / ${max.toLocaleString()}`;
    $(`${label}Bar`).style.width = `${max ? (100 * me[key]) / max : 0}%`;
  }
  $("enText").textContent =
    me.boostCooldown > 0
      ? `CD ${me.boostCooldown.toFixed(1)}s`
      : `${Math.ceil(me.heat)} / 100`;
  $("enBar").style.width = `${me.heat}%`;
  $("enBar").style.background = me.overheated ? "#ff785b" : "#e7c875";
  $("dpText").textContent = `${Math.ceil(me.dp)} / 1000`;
  $("dpBar").style.width = `${me.dp / 10}%`;
  const match = state.match;
  if (match) {
    const secs = Math.ceil(match.remaining);
    $("matchTime").textContent =
      `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`;
    for (const [key, team] of [
      ["A", 0],
      ["B", 1],
    ]) {
      $(`team${key}Value`).textContent = `${match.gauge[team]} / 5000`;
      $(`team${key}Bar`).style.width =
        `${Math.max(0, Math.min(100, match.gauge[team] / 50))}%`;
    }
    if (match.ended)
      $("notice").textContent =
        `作战结束 / ${match.gauge[0] === match.gauge[1] ? "平局" : match.gauge[0] > match.gauge[1] ? "队伍 A 获胜" : "队伍 B 获胜"}`;
  }
  $("primaryWeaponName").textContent = model.weapons[me.primarySlot || 1].name;
  const energyPercent = Math.max(
    0,
    Math.min(100, Math.floor((me.en / model.unit.stats.en) * 100)),
  );
  const weaponPercent = (slot) => {
    const w = model.weapons[slot];
    if (w.energyMode === "heat")
      return `${Math.round(me.weaponHeat?.[slot] || 0)}%`;
    if (w.energyMode === "magazine")
      return `${me.ammo[slot]}/${w.tuning.magazine}`;
    return "∞";
  };
  $("ammoBeam").textContent = weaponPercent(me.primarySlot || 1);
  $("ammoVulcan").textContent =
    me.secondaryEnabled === false ? "--" : weaponPercent(2);
  $("meleeEnergy").textContent = weaponPercent(0);
  for (const [el, slot] of [
    ["ammoBeam", me.primarySlot || 1],
    ["ammoVulcan", 2],
  ]) {
    $(el).classList.toggle("overheat", !!me.weaponHeatLocked?.[slot]);
    $(el).dataset.mode =
      model.weapons[slot].energyMode === "heat"
        ? "HEAT"
        : model.weapons[slot].energyMode === "magazine"
          ? "MAG"
          : "READY";
    $(el).title =
      model.weapons[slot].energyMode === "heat" ? "HEAT" : "MAGAZINE";
  }
  $("weaponEnergyBar").style.width = `${energyPercent}%`;
  $("weaponEnergyBar").classList.toggle(
    "low",
    me.en / model.unit.stats.en <= 0.25,
  );
  $("energyState").textContent =
    `${Math.floor(me.en)} / ${model.unit.stats.en}`;
  for (const [iconId, slotId] of [
    ["meleeIcon", 0],
    ["primaryIcon", me.primarySlot || 1],
    ["secondaryIcon", 2],
  ]) {
    const icon = model.weapons[slotId].icon;
    const img = $(iconId);
    img.hidden = !icon;
    if (icon && img.dataset.asset !== icon) {
      img.src = assetUrl(icon);
      img.dataset.asset = icon;
    }
  }
  document
    .querySelectorAll("[data-slot]")
    .forEach((b) =>
      b.classList.toggle(
        "selected",
        (Number(b.dataset.slot) === 0 ? 0 : me.primarySlot || 1) === me.slot,
      ),
    );
  $("supplyNotice").textContent = me.en <= 0 ? "需要补给" : "";
  for (const [button, slotId] of [
    [document.querySelector('[data-slot="0"]'), 0],
    [document.querySelector('[data-slot="1"]'), me.primarySlot || 1],
    [$("secondaryButton"), 2],
  ]) {
    const weapon = model.weapons[slotId];
    const reloading = me.reload > 0 && me.reloadSlot === slotId;
    const remaining =
      slotId === 2
        ? Math.max(0, (me.secondaryReady || 0) - state.time)
        : Math.max(0, (me.weaponReady[slotId] || 0) - state.time);
    const duration =
      slotId === 2
        ? weapon.burst?.cooldown || 1
        : slotId === 0
          ? model.melee.duration
          : weapon.tuning.interval;
    const progress = reloading
      ? 1 - me.reload / weapon.tuning.reload
      : remaining / duration;
    button.style.setProperty(
      "--action-fill",
      `${Math.max(0, Math.min(1, progress)) * 100}%`,
    );
    button.classList.toggle("reloading", reloading);
    button.classList.toggle("cooling", !reloading && remaining > 0);
    button.dataset.actionProgress = String(Math.max(0, Math.min(1, progress)));
  }
  $("status").textContent = me.stun
    ? me.stun === "down"
      ? "倒地 / 恢复中"
      : "失衡 / 硬直"
    : me.switchUntil > state.time
      ? "切换武器"
      : me.overheated
        ? "推进器过热 · 恢复中"
        : me.guarding
          ? "盾牌防御 · 正面抵挡"
          : me.boosting
            ? "推进器启动"
            : `击毁 ${me.kills} · ${Math.round(fps)} FPS`;
  $("target").textContent = me.lock ? `LOCK ON / ${me.lock.toUpperCase()}` : "";
  $("target").style.color = me.lock ? "#ffb277" : "#9ab5bc";
  sortieUI.update(state, me);
}
function drawWorld(me, actors, time) {
  ctx.fillStyle = "#14222c";
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate(anchor.x, anchor.y);
  ctx.scale(cameraZoom, cameraZoom);
  ctx.translate(-me.x, -me.y);
  drawBattleMap(ctx, data.battleMap, mapCanvas, state.buildings);
  for (const p of state.points || []) {
    ctx.strokeStyle =
      p.owner == null ? "#b9bcc2" : p.owner ? "#ff707b" : "#65cfff";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.stroke();
    if (p.progress) {
      ctx.strokeStyle = (p.owner ?? p.capturing) ? "#ff707b" : "#65cfff";
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(
        p.x,
        p.y,
        p.radius,
        -Math.PI / 2,
        -Math.PI / 2 + p.progress * Math.PI * 2,
      );
      ctx.stroke();
    }
    ctx.fillStyle = ctx.strokeStyle;
    ctx.font = "bold 32px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(p.name, p.x, p.y - 80);
  }
  for (const a of actors) {
    if (a.hp <= 0 && time - a.clipStart >= data.presentation.deathDelay)
      continue;
    if (settings.shadows) {
      ctx.fillStyle = "#0005";
      ctx.beginPath();
      ctx.ellipse(a.x + 6, a.y + 12, 35, 27, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    drawActor(ctx, data, images, a, time);
    if (a.hp > 0 && (a.spawnProtectedUntil || 0) > state.time) {
      ctx.strokeStyle = "#8beaffaa";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(a.x, a.y, 48 + Math.sin(time * 5) * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  for (const p of state.projectiles)
    drawProjectile(ctx, data, effectImages, p, Math.max(0, time - state.time));
  effects.draw(ctx, actors, time, me, started && !document.hidden);
  ctx.restore();
  for (const a of actors.filter((a) => a.id !== id && a.hp > 0)) {
    const p = screen(a, me);
    if (p.x < 30 || p.x > W - 30 || p.y < 100 || p.y > H - 80) continue;
    ctx.fillStyle = "#14232bea";
    ctx.fillRect(p.x - 43, p.y - 66, 86, 5);
    ctx.fillStyle = a.team === 0 ? "#72c7ff" : "#ff7d86";
    ctx.fillRect(
      p.x - 43,
      p.y - 66,
      (86 * a.hp) / unitData(data, a).unit.stats.hp,
      5,
    );
    text(
      a.name || a.id.toUpperCase(),
      p.x,
      p.y - 78,
      13,
      a.team === 0 ? "#72c7ff" : "#ff7d86",
    );
    drawRoleBadge(ctx, unitData(data, a).unit.combatRole, p.x - 68, p.y - 74);
    if (a.id === me.lock) {
      ctx.strokeStyle = "#ffb77c";
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x - 55, p.y - 55, 110, 110);
      text(
        `${Math.round(Math.hypot(a.x - me.x, a.y - me.y))} u`,
        p.x,
        p.y + 82,
        14,
        "#ffbd85",
      );
    }
  }
  ctx.strokeStyle = me.lock ? "#ffb77c" : "#9bd3d2";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const target = actors.find((a) => a.id === me.lock);
  const lead = target
    ? lockAimPoint(
        unitData(data, me),
        me,
        target,
        me.slot > 0 ? muzzlePosition(data, me, me.slot, time) : me,
      )
    : null;
  const reticle = target ? screen(lead, me) : cursor;
  ctx.moveTo(reticle.x - 6, reticle.y);
  ctx.lineTo(reticle.x + 6, reticle.y);
  ctx.moveTo(reticle.x, reticle.y - 6);
  ctx.lineTo(reticle.x, reticle.y + 6);
  for (const side of [-1, 1]) {
    ctx.moveTo(reticle.x + side * 14, reticle.y - 12);
    ctx.lineTo(reticle.x + side * 22, reticle.y - 12);
    ctx.lineTo(reticle.x + side * 22, reticle.y + 12);
    ctx.lineTo(reticle.x + side * 14, reticle.y + 12);
  }
  ctx.stroke();
  const weapon = unitData(data, me).weapons[me.slot],
    tune = weaponTuning(unitData(data, me), me.slot);
  const reloading = me.reload > 0 && me.reloadSlot === me.slot;
  const remaining = Math.max(
    0,
    (me.weaponReady?.[me.slot] || 0) - state.time,
    (me.switchUntil || 0) - state.time,
  );
  const blocked =
    me.guarding ||
    me.hp <= 0 ||
    me.stun ||
    me.weaponHeatLocked?.[me.slot] ||
    (tune.magazine && me.ammo[me.slot] <= 0) ||
    me.en < (weapon.energyCost || 0);
  const progress = reloading
    ? 1 - me.reload / tune.reload
    : blocked
      ? 0
      : 1 - Math.min(1, remaining / Math.max(0.01, tune.interval));
  ctx.fillStyle = "#0a1829dd";
  ctx.fillRect(reticle.x - 27, reticle.y + 23, 54, 6);
  ctx.fillStyle = reloading
    ? "#edcf68"
    : blocked || remaining > 0
      ? "#e97676"
      : "#83eee3";
  ctx.fillRect(reticle.x - 27, reticle.y + 23, 54 * Math.max(0, progress), 6);
  if (!blocked && !reloading && remaining <= 0)
    text("OK", reticle.x, reticle.y + 43, 11, "#a4f6ed");
  if (target && me.slot > 0 && lead !== target) {
    const center = screen(target, me);
    ctx.strokeStyle = "#7de4d4";
    ctx.setLineDash([4, 5]);
    ctx.beginPath();
    ctx.moveTo(center.x, center.y);
    ctx.lineTo(reticle.x, reticle.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const hit = state.events.findLast(
    (e) =>
      e.owner === id &&
      (e.type === "hit" || e.type === "block") &&
      time - e.t < 0.2,
  );
  if (hit) {
    ctx.strokeStyle = hit.type === "block" ? "#83b6eb" : "#fff0a0";
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const [x, y] of [
      [-1, -1],
      [-1, 1],
      [1, -1],
      [1, 1],
    ]) {
      ctx.moveTo(reticle.x + x * 12, reticle.y + y * 12);
      ctx.lineTo(reticle.x + x * 24, reticle.y + y * 24);
    }
    ctx.stroke();
  }
  // North-up radar follows the player, independent of camera zoom.
  const radar = { x: 44, y: 36, size: 250, range: 1000 };
  ctx.fillStyle = "#0a1722df";
  ctx.fillRect(radar.x, radar.y, radar.size, radar.size);
  ctx.strokeStyle = "#52707b";
  ctx.strokeRect(radar.x, radar.y, radar.size, radar.size);
  ctx.save();
  ctx.beginPath();
  ctx.rect(radar.x + 3, radar.y + 3, radar.size - 6, radar.size - 6);
  ctx.clip();
  ctx.globalAlpha = 0.7;
  ctx.drawImage(
    mapCanvas,
    radar.x + 125 - (me.x / radar.range) * 120,
    radar.y + 125 - (me.y / radar.range) * 120,
    (data.battleMap.width / radar.range) * 120,
    (data.battleMap.height / radar.range) * 120,
  );
  ctx.globalAlpha = 1;
  for (const a of actors.filter((a) => a.hp > 0)) {
    const x = radar.x + 125 + ((a.x - me.x) / radar.range) * 120,
      y = radar.y + 125 + ((a.y - me.y) / radar.range) * 120;
    ctx.fillStyle =
      a.id === id ? "#61ef91" : a.team === me.team ? "#65aaff" : "#ff5757";
    ctx.beginPath();
    ctx.arc(x, y, a.id === id ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  text("N / RADAR", 169, 309, 13);
  for (const enemy of actors.filter(
    (a) => a.hp > 0 && a.team !== me.team && a.lock === me.id,
  )) {
    const angle = Math.atan2(enemy.y - me.y, enemy.x - me.x),
      dx = Math.cos(angle),
      dy = Math.sin(angle);
    const radius = Math.min(
      (W / 2 - 24) / Math.max(0.001, Math.abs(dx)),
      (H / 2 - 24) / Math.max(0.001, Math.abs(dy)),
    );
    ctx.save();
    ctx.translate(W / 2 + dx * radius, H / 2 + dy * radius);
    ctx.rotate(angle);
    ctx.fillStyle = "rgba(255,45,45,0.55)";
    ctx.beginPath();
    ctx.moveTo(17, 0);
    ctx.lineTo(-20, -19);
    ctx.lineTo(-10, 0);
    ctx.lineTo(-20, 19);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
function frame(now) {
  const hidePads = !touchScreen.matches || Boolean(blocked());
  if ($("touchControls").hidden !== hidePads) {
    $("touchControls").hidden = hidePads;
    if (hidePads) {
      clearPads();
      send();
    }
  }
  const dt = (now - lastFrame) / 1000;
  lastFrame = now;
  if (!started) base?.frame(now / 1000);
  if (localWorld) {
    localAccumulator += Math.min(0.15, dt);
    while (localAccumulator >= 1 / 60) {
      send();
      localWorld.step(1 / 60);
      localAccumulator -= 1 / 60;
    }
    acceptState(localWorld.snapshot());
    if (state.match.ended && state.match.returnRemaining === 0) returnToRoom();
  }
  fps = fps * 0.95 + Math.min(240, 1 / Math.max(dt, 0.001)) * 0.05;
  if (state && images) {
    const elapsed = Math.min(0.1, Math.max(0, (now - received) / 1000)),
      alpha = Math.min(
        1,
        elapsed / Math.max(1 / 60, state.time - (previous?.time ?? state.time)),
      ),
      old = new Map(previous?.actors.map((a) => [a.id, a]) || []);
    const actors = state.actors.map((a) => {
      if (a.id === id && a.hp > 0) {
        const active = !blocked();
        const input = {
          x: active ? (touch.x || Number(keys.has("KeyD")) - Number(keys.has("KeyA"))) : 0,
          y: active ? (touch.y || Number(keys.has("KeyS")) - Number(keys.has("KeyW"))) : 0,
        };
        const velocity = movementVelocity(unitData(data, a).unit, a, input);
        const x = a.x;
        const y = a.y;
        const target = state.actors.find((b) => b.id === lock && b.hp > 0);
        return {
          ...a,
          x,
          y,
          angle: a.angle,
        };
      }
      const b = old.get(a.id);
      return b && a.hp > 0 && b.hp > 0
        ? {
            ...a,
            x: b.x + (a.x - b.x) * alpha,
            y: b.y + (a.y - b.y) * alpha,
            angle: b.angle + wrap(a.angle - b.angle) * alpha,
          }
        : a;
    });
    const me = actors.find((a) => a.id === id);
    // Physics stays at 60 Hz; animation uses the continuous render clock.
    visualTime = state.time + (localWorld ? localAccumulator : elapsed);
    if (me) {
      effects.ingest(state.events, visualTime, me, started && !document.hidden);
      cameraAnchor = spectator.view(data, me, actors, visualTime);
      drawWorld(cameraAnchor, actors, visualTime);
      audio.update(
        actors,
        me,
        visualTime,
        started &&
          !document.hidden &&
          !$("inspector").open &&
          performance.now() - received < 300,
      );
      updateHud(me);
    }
  }
  if ($("inspector").open && images) {
    const c = $("preview").getContext("2d");
    c.clearRect(0, 0, 640, 420);
    const clip = $("clipSelect").value;
    drawActor(
      c,
      data,
      images,
      {
        x: 320,
        y: 220,
        angle: -Math.PI / 2,
        clip,
        clipStart: 0,
        slot: Number($("previewSlot").value),
        shield: data.unit.shield.hp,
        preview: true,
        boosting: /OnMoving/.test(clip) && clip !== "OnMovingWalk",
        hp: data.unit.stats.hp,
      },
      now / 1000,
      6,
    );
  }
  requestAnimationFrame(frame);
}
try {
  data = await loadUnitData();
  mapCanvas = await loadBattleMap(data.battleMap);
  images = await loadImages(data);
  effectImages = await loadEffects(data);
  audio = new BattleAudio(data);
  effects = new CombatEffects(data, effectImages, audio);
  for (const name of Object.keys(data.animations))
    $("clipSelect").add(new Option(`${name} [ProjectGreed / MOD]`, name));
  $("clipSelect").value = "Common_Idle";
  $("assetInfo").textContent =
    `${Object.keys(images).length} 张贴图 · ${Object.keys(data.unit.skeleton).length} 个骨骼挂点 · ${Object.keys(data.animations).length} 段动画`;
  $("serverAddress").value = await serverAddress();
  base = new BaseUI(data, images, {
    join: joinRoom,
    loadout: (profile) => {
      slot = profile.main === 0 ? 0 : primarySlot(profile);
      transmit({ type: "loadout", loadout: profile });
      if (room?.local) {
        const p = room.players.find((p) => p.id === id);
        p.loadout = { ...profile };
        p.ready = false;
        renderRoom(room);
      }
    },
  });
  lobbyUI = new LobbyUI(data, mapCanvas, {
    connect,
    disconnect: () => leave(),
    create: (name, offline) =>
      offline ? createOfflineRoom(name) : joinRoom(name, true),
    addBot: (team) => {
      if (room?.local) {
        if (
          room.players.length >= 10 ||
          room.players.filter((p) => p.team === team).length >= 5
        )
          return;
        room.players.push(randomBot(data, ++botSerial, team));
        room.players.find((p) => p.id === id).ready = false;
        renderRoom(room);
      } else transmit({ type: "add_bot", team });
    },
    removeBot: (botId) => {
      if (room?.local) {
        room.players = room.players.filter((p) => p.id !== botId || !p.bot);
        room.players.find((p) => p.id === id).ready = false;
        renderRoom(room);
      } else transmit({ type: "remove_bot", id: botId });
    },
  });
  setInterval(() => {
    if (ws?.readyState === WebSocket.OPEN) {
      pingAt = performance.now();
      transmit({ type: "ping" });
    }
  }, 5000);
  slot =
    base.profile.main === 0
      ? 0
      : (state?.actors.find((a) => a.id === id)?.primarySlot ??
        primarySlot(base.profile));
  sortieUI = new SortieUI(
    data,
    base,
    mapCanvas,
    (loadout, spawnId) => {
      resetInput();
      lock = null;
      if (localWorld) {
        if (localWorld.deploy(id, loadout, spawnId)) {
          slot = primarySlot(loadout);
          sortieUI.panel.hidden = true;
        }
      } else transmit({ type: "deploy", loadout, spawnId });
    },
    resetInput,
    {
      isHost: () => room?.host === id,
      returnLobby: () => {
        if (
          room?.host !== id ||
          !state?.match.ended ||
          state.match.endElapsed < 3
        )
          return;
        if (localWorld) returnToRoom("lobby");
        else transmit({ type: "return_lobby" });
      },
    },
  );
  setInterval(send, 1000 / 60);
  const identity = $("playerIdentity");
  let savedId = "";
  try {
    savedId = localStorage.getItem("projectwar-player-id") || "";
  } catch {}
  const saveId = (value) => {
    const name = value
      .trim()
      .replace(/[\x00-\x1f\x7f]/g, "")
      .slice(0, 24);
    if (!name) return false;
    $("pilotName").value = name;
    try {
      localStorage.setItem("projectwar-player-id", name);
    } catch {}
    return true;
  };
  identity.addEventListener("cancel", (e) => e.preventDefault());
  $("identityForm").onsubmit = (e) => {
    e.preventDefault();
    if (saveId($("identityInput").value)) identity.close();
  };
  $("pilotName").onchange = () => {
    if (!saveId($("pilotName").value)) identity.showModal();
  };
  if (!saveId(savedId)) identity.showModal();
  $("launch").disabled = false;
  $("launch").textContent = "连接服务器";
  requestAnimationFrame(frame);
} catch (e) {
  $("launch").textContent = "加载失败，请刷新";
  $("notice").textContent = e.message;
  console.error(e);
}
// Read-only diagnostics for browser verification and future development.
window.ProjectWar = {
  get state() {
    return state;
  },
  get playerId() {
    return id;
  },
  get data() {
    return data;
  },
  get presentation() {
    return {
      effects: effects?.drawn,
      audio: audio?.counts,
      audioErrors: audio?.errors,
      buffers: audio?.buffers.size,
      footstepVoices: audio?.steps.size,
      boostVoices: audio?.loops.size,
    };
  },
  get animationTime() {
    return visualTime;
  },
  get camera() {
    const a = cameraAnchor;
    return a
      ? {
          spectating: spectator.target,
          angle: 0,
          x: a.x,
          y: a.y,
          zoom: cameraZoom,
        }
      : null;
  },
};
