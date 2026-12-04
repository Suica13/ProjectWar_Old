import {createActorInterest,StrategicContacts} from './public/actor-interest.js';
import {formationEligibility} from './public/formation-rules.js';
import {ENABLED_SUBMODES,factionRules,allowedInFactionBattle} from './public/faction-rules.js';
import {pvpMapById} from './public/pvp-map-catalog.js';
import {validAvatar} from './public/player-avatar.js';
import {NEWCITY_MAP} from './public/newcity-map.js';
import {interestSnapshot,validView} from './public/interest.js';
import { receivePilot } from "./public/pilot-sync.js";
import { roomCapacity, teamCapacity, mapFitsPlayers } from "./public/room-limits.js";
import { stateDelta, flightDelta, createViewPatchEncoder, createActorViewEncoder } from "./public/state-stream.js";
import { randomBytes } from "node:crypto";
import { teamSpawn } from "./public/battle-map.js";
import { unitData, normalizeLoadout, normalizeFormation, formationLoadouts, normalizeInventory } from "./public/catalog.js";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { WebSocketServer, WebSocket } from "ws";
import { World, TUNING } from "./public/simulation.js";
import { muzzlePosition } from "./public/skeleton.js";
import { randomBot,adaptBotLoadout,aiUnitCandidates } from "./public/ai.js";
const version = JSON.parse(fs.readFileSync(new URL("./package.json",import.meta.url),"utf8")).version;
const root = path.join(import.meta.dirname, "public");
const data = JSON.parse(
  fs.readFileSync(path.join(root, "assets/rgm79.json"), "utf8"),
);
export const server = http.createServer((req, res) => {
  res.writeHead(200, {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });
  res.end(
    JSON.stringify({
      service: "ProjectWar Server",
      version,
      websocket: "/ws",
      rooms: rooms.size,
    }),
  );
});
const wss = new WebSocketServer({
  server, path: "/ws", maxPayload: 65536,
  perMessageDeflate: {
    serverNoContextTakeover: false, clientNoContextTakeover: true,
    threshold: 1024, concurrencyLimit: 4,
    zlibDeflateOptions: { level: 2 },
  },
});
let serial = 0;
const rooms = new Map();
const sessions = new Map();
const reconnectGrace = 60000;
// Share 36 Mbit/s of snapshot traffic across all active battles on a 50 Mbit/s uplink.
const snapshotBytesPerSecond = 36_000_000 / 8;
// Only round the detached wire copy. The simulation, projectile trajectory
// baselines and event identities retain full precision.
function roundFields(object, fields, scale) {
  for (const field of fields) {
    const value = object[field];
    if (Number.isFinite(value)) object[field] = Math.round(value * scale) / scale;
  }
}
const motionFields = ["x","y","vx","vy","moveVX","moveVY","elevation","en","heat","walkSpeed"];
const timingFields = ["angle","moveAngle","boostAge","cooldown","dead","reload","walkStart","clipStart","switchUntil","animationEnd","dpProtection"];
function compactActors(state) {
  for (const actor of state.actors) {
    roundFields(actor,motionFields,10);
    roundFields(actor,timingFields,1000);
  }
  return state;
}
function hasSnapshotBudget(ws, now, share) {
  const budget = ws.snapshotBudget;
  const written = budget.socket.bytesWritten;
  budget.credit = Math.min(share * .1,
    budget.credit + share * (now - budget.at) / 1000 - (written - budget.written));
  budget.written = written;
  budget.at = now;
  return budget.credit >= 0;
}
const send = (ws, msg) => {
  if (ws.readyState !== WebSocket.OPEN) return;
  // Room state must eventually reach peers even when a batch of roster changes fills the socket.
  if(msg.type === "room"){
    ws.pendingRoom = msg;
    if(ws.roomSendTimer)return;
    const flush=()=>{
      ws.roomSendTimer=null;
      if(ws.readyState!==WebSocket.OPEN){ws.pendingRoom=null;return;}
      if(ws.bufferedAmount>=256000){ws.roomSendTimer=setTimeout(flush,20);ws.roomSendTimer.unref?.();return;}
      const next=ws.pendingRoom;ws.pendingRoom=null;if(next)ws.send(JSON.stringify(next));
    };
    flush();return;
  }
  if (ws.bufferedAmount < 256000) ws.send(JSON.stringify(msg));
};
function lobby(room) {
  const message = {
    type: "room",
    name: room.name,
    mapId:room.mapId||NEWCITY_MAP.id,
    rules:factionRules(room.rules),
    host: room.host,
    playing: !!room.world,
    players: [
      ...[...room.clients].map((ws) => ({
        id: ws.id,
        name: ws.name,
        avatar:ws.avatar,
        ready: ws.ready,
        disconnected: ws.readyState !== WebSocket.OPEN,
        team: ws.team,
        loadout: ws.loadout,
      })),
      ...(room.bots || []),
    ],
  };
  for (const ws of room.clients) send(ws, message);
  for (const client of wss.clients) if (!client.room) roomList(client);
}
function returnRoom(room, destination = "room") {
  room.world = null;room.strategicContacts=null;
  for (const ws of room.clients) {
    ws.ready = false;
    ws.streamBase = null;
    send(ws, { type: "returned", destination });
  }
  lobby(room);
}
function roomList(ws) {
  send(ws, {
    type: "rooms",
    onlinePlayers: [...wss.clients].filter((c) => !c.probe).length,
    rooms: [...rooms.values()].map((r) => ({
      name: r.name,
      mapId:r.mapId||NEWCITY_MAP.id,
      players: r.clients.size,
      bots: r.bots?.length || 0,
      playing: !!r.world,
    })),
  });
}
function loadout(value) {
  const profile = { ...value, ...normalizeLoadout(data, value) };
  return { ...normalizeLoadout(data, profile), inventory:normalizeInventory(profile.inventory), formation: normalizeFormation(profile.formation, profile.unit, normalizeInventory(profile.inventory)), formationKits: formationLoadouts(data,profile).map(c=>c.kit), loadouts: Object.fromEntries(formationLoadouts(data, profile).map(c => [c.unit, c.kit])) };
}
function leave(ws) {
  clearTimeout(ws.expiry);
  if(ws.readyState !== WebSocket.OPEN)sessions.delete(ws.token);
  const room = ws.room;
  if (!room) return;
  ws.streamBase = null;
  room.clients.delete(ws);
  room.world?.actors.delete(ws.id);
  ws.room = null;
  if (!room.clients.size) rooms.delete(room.name);
  else {
    if (room.host === ws.id) room.host = [...room.clients][0].id;
    lobby(room);
  }
  for (const client of wss.clients) if (!client.room) roomList(client);
}
wss.on("connection", (ws, req) => {
  if (wss.clients.size > 64) {
    ws.close(1013, "Server full");
    return;
  }
  const params = new URL(req.url,"http://localhost").searchParams;
  const token = params.get("resume"), stream=params.get("stream");
  ws.deltaStream = stream === "2" ? 2 : stream === "1" ? 1 : 0;
  ws.actorInterest = ws.deltaStream===2 && params.get("actors")==="contacts";
  ws.strategicContacts=ws.actorInterest&&params.get("contactHz")==="5";
  ws.sentFrame = ws.ackedFrame = 0;
  ws.frameTimes = new Map();
  ws.feedbackMs = 0;
  ws.snapshotBudget = { socket:req.socket, written:req.socket.bytesWritten, at:performance.now(), credit:0 };
  const previous = token && sessions.get(token);
  if (token && (!previous || (previous.disconnectedAt && Date.now()-previous.disconnectedAt >= reconnectGrace))) {
    send(ws,{type:"resume_failed"});ws.close(1008,"Session expired");return;
  }
  ws.id = previous?.id || `pilot-${++serial}`;
  ws.token = previous?.token || randomBytes(32).toString("hex");
  ws.last = Date.now();ws.alive = true;
  ws.ready = previous?.ready || false;
  if (previous) {
    clearTimeout(previous.expiry);
    for (const key of ["name","team","loadout","room","avatar"]) ws[key] = previous[key];
    if (ws.room) { ws.room.clients.delete(previous); ws.room.clients.add(ws); }
    previous.room = null;
    previous.terminate();
  }
  sessions.set(ws.token,ws);
  send(ws, { type: "welcome", id: ws.id, token:ws.token, resumed:!!previous });
  if (previous) {
    if(ws.room) lobby(ws.room);
    if(ws.room?.world) send(ws,ws.room.world.snapshot({borrowed:true}));
    send(ws,{type:"resumed",playing:!!ws.room?.world});
  }
  ws.on("pong",()=>{ws.alive=true});
  let count = 0,
    windowStart = Date.now(),
    chatAt = 0;
  ws.on("message", (raw) => {
    const now = Date.now();
    if (now - windowStart >= 1000) {
      count = 0;
      windowStart = now;
    }
    if (++count > 100) {
      ws.close(1008, "Rate exceeded");
      return;
    }
    try {
      const m = JSON.parse(raw);
      if (m.type === "frame_ack") {
        if (Number.isInteger(m.frame) && m.frame > ws.ackedFrame && ws.frameTimes.has(m.frame)) {
          const sample = performance.now() - ws.frameTimes.get(m.frame);
          ws.feedbackMs = ws.feedbackMs ? .85*ws.feedbackMs + .15*sample : sample;
          ws.ackedFrame = m.frame;
          for (const frame of ws.frameTimes.keys()) if (frame <= m.frame) ws.frameTimes.delete(frame);
        }
      } else if (m.type === "list_rooms") {
        ws.probe = !!m.statusOnly;
        roomList(ws);
      } else if (m.type === "ping") {
        send(ws, Number.isFinite(m.sentAt) ? {type:"pong",sentAt:m.sentAt} : {type:"pong"});
      } else if (
        m.type === "return_lobby" &&
        ws.room?.world?.requestReturn(ws.room.host === ws.id)
      ) {
        returnRoom(ws.room, "room");
      } else if (
        ["add_bot","fill_bots"].includes(m.type) &&
        ws.room?.host === ws.id &&
        !ws.room.world
      ) {
        const team = m.team === 0 ? 0 : 1;
        const members = [...ws.room.clients, ...ws.room.bots];
        if (
          members.length < roomCapacity(ws.room.mapId) &&
          members.filter((p) => p.team === team).length < teamCapacity(ws.room.mapId)
        ) {
          const count=m.type==="fill_bots"?Math.min(roomCapacity(ws.room.mapId)-members.length,teamCapacity(ws.room.mapId)-members.filter(p=>p.team===team).length):1;
          if(!aiUnitCandidates(data,pvpMapById(ws.room.mapId)||NEWCITY_MAP,factionRules(ws.room.rules),team).length){send(ws,{type:'error',message:'当前子模式没有可用的AI单位'});return;}
          for(let n=0;n<count;n++)ws.room.bots.push(randomBot(data, ++serial, team,Math.random,pvpMapById(ws.room.mapId)||NEWCITY_MAP,factionRules(ws.room.rules)));
          for (const c of ws.room.clients) c.ready = false;
          lobby(ws.room);
        }
      } else if (
        ["remove_bot","remove_all_bots"].includes(m.type) &&
        ws.room?.host === ws.id &&
        !ws.room.world
      ) {
        ws.room.bots = m.type === "remove_all_bots" ? [] : ws.room.bots.filter((b) => b.id !== m.id);
        for (const c of ws.room.clients) c.ready = false;
        lobby(ws.room);
      } else if(m.type === "join_team" && ws.room && !ws.room.world && [0,1].includes(m.team)) {
        if([...ws.room.clients,...ws.room.bots].filter(p=>p.team===m.team).length<teamCapacity(ws.room.mapId)){
          ws.team=m.team;for(const c of ws.room.clients)c.ready=false;lobby(ws.room);
        }
      } else if(m.type === "kick_player" && ws.room?.host===ws.id && !ws.room.world && m.id!==ws.id){
        const target=[...ws.room.clients].find(c=>c.id===m.id);
        if(target){const room=ws.room;send(target,{type:"kicked"});leave(target);for(const c of room.clients)c.ready=false;lobby(room);}
      } else if (m.type === "loadout" && ws.room && !ws.room.world) {
        ws.loadout = loadout(m.loadout);
        ws.ready = false;
        lobby(ws.room);
      } else if(m.type==='room_rules'&&ws.room?.host===ws.id&&!ws.room.world){
        if(!ENABLED_SUBMODES.includes(m.rules?.submode)){send(ws,{type:'error',message:'该子模式尚未开放'});return;}
        ws.room.rules=factionRules(m.rules);for(const c of ws.room.clients)c.ready=false;lobby(ws.room);
      } else if(m.type==='avatar') {ws.avatar=validAvatar(m.avatar);if(ws.room)lobby(ws.room);
      } else if(m.type==='room_map'&&ws.room?.host===ws.id&&!ws.room.world){
        if(!pvpMapById(m.mapId))return;
        if(!mapFitsPlayers([...ws.room.clients,...ws.room.bots],m.mapId)){send(ws,{type:'error',message:'\u73a9\u5bb6\u4eba\u6570\u8d85\u51fa\u4e0a\u9650\uff0c\u65e0\u6cd5\u9009\u62e9\u8be5\u5730\u56fe'});return;}
        ws.room.mapId=m.mapId;for(const c of ws.room.clients)c.ready=false;lobby(ws.room);
      } else if (m.type === "join") {
        if (ws.room) return;
        const name = String(m.room || "ROOM-01").slice(0, 32);
        let room = rooms.get(name);
        if (m.create && room) {
          send(ws, { type: "error", message: "房间名称已存在" });
          return;
        }
        if (
          room?.world ||
          (room?.clients.size || 0) + (room?.bots.length || 0) >= roomCapacity(room?.mapId)
        ) {
          send(ws, { type: "error", message: "房间正在作战或人数已满" });
          return;
        }
        if (!room) {
          room = {
            name,
            rules:factionRules(),
            host: ws.id,
            clients: new Set(),
            bots: [],
            world: null,
          };
          rooms.set(name, room);
        }
        ws.name = String(m.name || ws.id).slice(0, 24);
        ws.avatar=validAvatar(m.avatar);
        ws.loadout = loadout(m.loadout);
        const counts = [0, 1].map(
          (team) =>
            [...room.clients, ...room.bots].filter((p) => p.team === team)
              .length,
        );
        ws.team = counts[0] <= counts[1] ? 0 : 1;
        ws.room = room;
        ws.ready = false;
        room.clients.add(ws);
        lobby(room);
      } else if (m.type === "ready" && ws.room && !ws.room.world) {
        if (ws.room.host !== ws.id) {
          if(!ws.ready&&!formationEligibility(data,formationLoadouts(data,ws.loadout),ws.room.rules,ws.team).available.length){send(ws,{type:'error',message:'\u7f16\u7ec4\u4e2d\u6ca1\u6709\u53ef\u7528\u5355\u4f4d\uff0c\u65e0\u6cd5\u51c6\u5907'});return;}
          ws.ready = !ws.ready;
        }
        lobby(ws.room);
      } else if (
        m.type === "start" &&
        ws.room?.host === ws.id &&
        !ws.room.world
      ) {
        const room = ws.room;
        if (![...room.clients].every((c) => c.readyState === WebSocket.OPEN && (c.id === room.host || c.ready))) {
          send(ws, { type: "error", message: "所有玩家准备后才能开始作战" });
          return;
        }
        if(!mapFitsPlayers([...room.clients,...room.bots.map(b=>({...b,bot:true}))],room.mapId)||[0,1].some(t=>[...room.clients,...room.bots].filter(p=>p.team===t).length>teamCapacity(room.mapId))){send(ws,{type:'error',message:'Team capacity exceeded'});return;}
        const battleMap=pvpMapById(room.mapId)||NEWCITY_MAP;
        const rules=factionRules(room.rules);
        if([...room.clients].some(c=>!formationEligibility(data,formationLoadouts(data,c.loadout),rules,c.team).available.length)){send(ws,{type:'error',message:'编组中没有符合房间规则的可用单位'});return;}
        if(room.bots.some(b=>!aiUnitCandidates(data,battleMap,rules,b.team).length)){send(ws,{type:'error',message:'当前子模式没有可用的AI单位'});return;}
        const world = new World(data, false, battleMap);
        world.match.factionRules=rules;
        room.world = world;room.strategicContacts=new StrategicContacts();
        world.muzzle = (a, slot) =>
          muzzlePosition(data, a, slot, world.time, TUNING.scale);
        let n = 0;
        for (const c of room.clients) {
          const spawn = teamSpawn(battleMap, c.team, n++, [
            ...world.actors.values(),
          ]);
          const a = world.add(c.id, false, spawn.x, spawn.y);
          a.team = c.team;
          world.equip(a, c.loadout);
          a.angle = spawn.angle;
          a.name = c.name;
          world.awaitDeployment(a);
        }
        for (const bot of room.bots) {
          adaptBotLoadout(data,bot,battleMap,rules);
          const a = world.add(bot.id, true);
          a.team = bot.team;
          world.equip(a, bot.loadout);
          a.name = bot.name;
          world.awaitDeployment(a);
          world.deploy(a.id, bot.loadout);
        }
        lobby(room);
        world.beginIntro();
        for (const c of room.clients) {
          c.streamBase = null;c.view=null;
          c.ackedFrame = c.sentFrame;
          c.frameTimes.clear();
          c.feedbackMs = 0;
          send(c, { type: "started" });
        }
      } else if(m.type === "select_deployment" && ws.room?.world){
        ws.room.world.selectDeployment(ws.id,m.loadout,m.spawnId);
      } else if (m.type === "deploy" && ws.room?.world) {
        const ok = ws.room.world.deploy(ws.id, m.loadout, m.spawnId);
        send(ws, { type: "deployment", ok });
      } else if (m.type === "input" && ws.room?.world) {
        if(validView(m.view))ws.view=m.view;
        if(m.pilot)receivePilot(ws.room.world,ws.id,m.pilot);
        else ws.room.world.input(ws.id, m);
        const actor = ws.room.world.actors.get(ws.id);
        if (actor && Number.isSafeInteger(m.seq) && m.seq >= 0) actor.inputSeq = m.seq;
        ws.last = now;
      } else if (m.type === "leave") leave(ws);
      else if (m.type === "chat" && ws.room && now - chatAt > 400) {
        chatAt = now;
        const text = String(m.text || "")
          .trim()
          .slice(0, 180);
        if (text)
          for (const c of ws.room.clients)
            send(c, { type: "chat", name: ws.name, text });
      }
    } catch {
      ws.close(1007, "Invalid JSON");
    }
  });
  ws.on("error", () => {});
  ws.on("close", () => {
    if(sessions.get(ws.token)!==ws)return;
    ws.disconnectedAt=Date.now();
    ws.room?.world?.input(ws.id,{});
    if(ws.room)lobby(ws.room);
    ws.expiry=setTimeout(()=>leave(ws),reconnectGrace);ws.expiry.unref();
  });
});
let lastTick = performance.now(),
  accumulator = 0;
const timer = setInterval(() => {
  const now = performance.now();
  accumulator += Math.min(0.25, (now - lastTick) / 1000);
  lastTick = now;
  for (const ws of sessions.values())
    if (ws.readyState !== WebSocket.OPEN || Date.now() - ws.last > 500) {
      const world=ws.room?.world,actor=world?.actors.get(ws.id);
      world?.input(ws.id, {});
      if(actor?.clientControlled){world.freezeMotion(actor);actor.attack=null;actor.charging=false;actor.missileLockProgress=0;}
    }
  let advanced = false;
  while (accumulator >= 1 / 60) {
    for (const room of rooms.values()) room.world?.step(1 / 60);
    accumulator -= 1 / 60;
    advanced = true;
  }
  if (!advanced) return;
  let recipients = 0;
  for (const ws of wss.clients) if (ws.room?.world && ws.readyState === WebSocket.OPEN) recipients++;
  const share = snapshotBytesPerSecond / Math.max(1, recipients);
  for (const room of rooms.values())
      if (room.world && now - (room.lastSnapshot || 0) >= 1000 / 20) {
        room.lastSnapshot = (room.lastSnapshot || now - 1000 / 20) + 1000 / 20;
        if (now - room.lastSnapshot > 1000 / 20) room.lastSnapshot = now;
        if (room.world.match.ended && room.world.match.returnRemaining === 0) {
          returnRoom(room);
          continue;
        }
        const peers = [...room.clients].filter(ws => {
          const window = Math.min(6, Math.max(3, Math.ceil(ws.feedbackMs / 50) + 1));
          return ws.readyState === WebSocket.OPEN && !ws.snapshotPending && !ws.bufferedAmount &&
            hasSnapshotBudget(ws,now,share) && (!ws.deltaStream || ws.sentFrame - ws.ackedFrame < window);
        });
        if (!peers.length) continue;
        const snapshot=room.world.snapshot({borrowed:true});
        const full = peers.some(ws=>!ws.deltaStream)?JSON.stringify(snapshot):null;
        const shared = peers.some(ws => ws.deltaStream) ? compactActors(structuredClone(snapshot)) : null;
        const legacyPatches = new Map(), flightPatches = new Map(),actorPatchCache=new WeakMap();
        const encodeView=shared&&createViewPatchEncoder(shared);
        const actorViews=peers.some(ws=>ws.actorInterest) && createActorInterest(shared,peers.some(ws=>ws.strategicContacts)?room.strategicContacts:undefined);
        const encodeActorView=actorViews && createActorViewEncoder(shared);
        const world = room.world;
        const deliver = ws => {
          ws.snapshotPending = false;
          if (ws.readyState !== WebSocket.OPEN || ws.bufferedAmount || ws.room !== room || room.world !== world) return;
          if (!ws.deltaStream) { ws.send(full); return; }
          const view=ws.deltaStream===2?interestSnapshot(shared,ws.view,ws.id):shared;
          const current=ws.actorInterest?actorViews(view,ws.view,ws.id,ws.strategicContacts):view;
          const frame = ++ws.sentFrame;
          ws.frameTimes.set(frame,performance.now());
          if (ws.streamBase) {
            let patch;
            if (ws.actorInterest) {
              patch=encodeActorView(ws.streamBase,current);
            } else if (current!==shared) {
              patch=encodeView(ws.streamBase,current.projectiles);
            } else {
              const patches = ws.deltaStream === 2 ? flightPatches : legacyPatches;
              const encode = ws.deltaStream === 2 ? flightDelta : stateDelta;
              if (!patches.has(ws.streamBase)) patches.set(ws.streamBase, JSON.stringify(encode(ws.streamBase,current,actorPatchCache)));
              patch=patches.get(ws.streamBase);
            }
            ws.send('{"type":"state_patch","frame":' + frame + ',"delta":' + patch + '}');
          } else {
            ws.send('{"type":"state_full","frame":' + frame + ',"state":' + JSON.stringify(current) + '}');
          }
          ws.streamBase = current;
        };
        for (const [index,ws] of peers.entries()) {
          // Spread a large broadcast across one update instead of filling the
          // shared uplink at once. Control messages can pass between batches.
          const delay = peers.length >= 16 ? Math.floor(index*32/peers.length) : 0;
          if (delay) {
            ws.snapshotPending = true;
            setTimeout(deliver,delay,ws);
          } else deliver(ws);
        }
      }
}, 1000 / 60);
const heartbeat=setInterval(()=>{
  for(const ws of wss.clients){if(!ws.alive){ws.terminate();continue;}ws.alive=false;ws.ping();}
},10000);
server.on("close", () => {
  clearInterval(heartbeat);
  for(const ws of sessions.values())clearTimeout(ws.expiry);
  clearInterval(timer);
  for (const ws of wss.clients) ws.terminate();
  wss.close();
});
const config = JSON.parse(
  fs.readFileSync(path.join(import.meta.dirname, "cfg.json"), "utf8"),
);
const port = Number(process.env.PORT ?? config.port),
  host = process.env.HOST || "0.0.0.0";
if (
  !Number.isInteger(port) ||
  port < 0 ||
  port > 65535 ||
  (!process.env.PORT && port === 0)
)
  throw Error("cfg.json 的 port 必须是 1–65535 的整数");
server.listen(port, host, () =>
  console.log(`ProjectWar ${version} — http://${host}:${server.address().port}`),
);
